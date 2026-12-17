-- 034: One image model for every uploaded image (#99).
--
-- Every image is one `images` row, whatever it is used for. `image_links`
-- tags an image with an entity (`depicts`) or makes it that entity's display
-- image (portrait, banner, cover, icon, map). `image_map_settings` holds the
-- grid of a combat-map image, so a map can be reused across fights (#101).
--
-- Access is per image, the scene rule of 010: owner, GM, the assistant, or a
-- document_access row with entity_type = 'image'. No link grants access,
-- whatever its role, so a portrait can be hidden while its person is visible.
-- The one exception keeps "players see what they see today": an image that a
-- combat session uses as its map is readable by every signed-in user, like
-- combat_maps itself (014).
--
-- A link is visible when both its image and its entity are, so a player never
-- sees a tag to an entity hidden from them (enemy links stay GM-only).
--
-- `images` policies read document_access and combat_maps, never image_links,
-- so there is no policy cycle between the two tables.
--
-- The old image columns (people.image, places.image, ...) and the scenes
-- tables stay until a follow-up migration drops them.

-- ============================================================================
-- TYPES
-- ============================================================================

CREATE TYPE image_kind AS ENUM ('scene', 'portrait', 'banner', 'location', 'combat_map', 'icon', 'other');
CREATE TYPE image_entity_type AS ENUM ('person', 'place', 'quest', 'note', 'enemy', 'achievement', 'historic_event');
CREATE TYPE image_link_role AS ENUM ('depicts', 'portrait', 'banner', 'cover', 'icon', 'map');

-- ============================================================================
-- TABLES
-- ============================================================================

CREATE TABLE images (
  id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  storage_path      TEXT NOT NULL,   -- in the tenant bucket, images/<image id>/<name>-<nanoid>.<ext>
  width             INTEGER CHECK (width > 0),
  height            INTEGER CHECK (height > 0),
  mime              TEXT,
  bytes             BIGINT CHECK (bytes >= 0),
  sha256            TEXT,
  kind              image_kind NOT NULL DEFAULT 'other',
  caption           TEXT,            -- Markdown, a mention source
  alt_text          TEXT,
  credit            TEXT,
  in_game_day       BIGINT,
  in_game_precision TEXT CHECK (in_game_precision IN ('day', 'month', 'year')),
  owner_id          UUID DEFAULT auth.uid() REFERENCES users(id),
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  modified_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT images_in_game_date_pair CHECK ((in_game_day IS NULL) = (in_game_precision IS NULL))
);

-- Duplicate detection on upload; the same file may legitimately exist twice.
CREATE INDEX idx_images_sha256 ON images(sha256);
CREATE INDEX idx_images_owner ON images(owner_id);

-- The grid of a combat-map image. Defaults and checks as combat_maps (014).
CREATE TABLE image_map_settings (
  image_id      UUID PRIMARY KEY REFERENCES images(id) ON DELETE CASCADE,
  grid_enabled  BOOLEAN NOT NULL DEFAULT true,
  grid_size     REAL NOT NULL DEFAULT 70 CHECK (grid_size BETWEEN 10 AND 500),   -- cell edge, in image pixels
  grid_offset_x REAL NOT NULL DEFAULT 0,
  grid_offset_y REAL NOT NULL DEFAULT 0,
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Polymorphic like mentions and document_access: entity_id points into the
-- table named by entity_type. Triggers below stand in for the foreign key.
CREATE TABLE image_links (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  image_id    UUID NOT NULL REFERENCES images(id) ON DELETE CASCADE,
  entity_type image_entity_type NOT NULL,
  entity_id   UUID NOT NULL,
  role        image_link_role NOT NULL DEFAULT 'depicts',
  sort_order  INTEGER NOT NULL DEFAULT 0,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT image_links_unique UNIQUE (image_id, entity_type, entity_id, role)
);

-- One portrait, banner, cover and icon per entity. Tags and maps are many.
CREATE UNIQUE INDEX idx_image_links_display_role ON image_links(entity_type, entity_id, role)
  WHERE role IN ('portrait', 'banner', 'cover', 'icon');
CREATE INDEX idx_image_links_entity ON image_links(entity_type, entity_id);

-- DELETE payloads carry the whole row.
ALTER TABLE image_links REPLICA IDENTITY FULL;

-- The map of a fight is an image; its grid comes from image_map_settings.
-- The old image / size / grid columns stay unread until the follow-up drop.
ALTER TABLE combat_maps ADD COLUMN image_id UUID REFERENCES images(id) ON DELETE SET NULL;
CREATE INDEX idx_combat_maps_image ON combat_maps(image_id);

-- ============================================================================
-- HELPERS
-- ============================================================================

-- Whether the caller can see an entity. SECURITY INVOKER on purpose: the
-- lookup runs under the caller's own RLS, so "visible" means exactly what
-- the entity table's select policy says (drafts, enemies and all).
CREATE FUNCTION entity_visible(p_type image_entity_type, p_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
BEGIN
  CASE p_type
    WHEN 'person'         THEN RETURN EXISTS (SELECT 1 FROM people WHERE id = p_id);
    WHEN 'place'          THEN RETURN EXISTS (SELECT 1 FROM places WHERE id = p_id);
    WHEN 'quest'          THEN RETURN EXISTS (SELECT 1 FROM quests WHERE id = p_id);
    WHEN 'note'           THEN RETURN EXISTS (SELECT 1 FROM notes WHERE id = p_id);
    WHEN 'enemy'          THEN RETURN EXISTS (SELECT 1 FROM enemies WHERE id = p_id);
    WHEN 'achievement'    THEN RETURN EXISTS (SELECT 1 FROM achievements WHERE id = p_id);
    WHEN 'historic_event' THEN RETURN EXISTS (SELECT 1 FROM historic_events WHERE id = p_id);
    ELSE RETURN FALSE;
  END CASE;
END;
$$;

-- Whether the caller may change an entity's display images. Owner or GM for
-- people, places, quests, notes and achievements; GM only for enemies and
-- historic events.
CREATE FUNCTION may_update_entity(p_type image_entity_type, p_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_owner_id UUID;
BEGIN
  IF is_gm() THEN
    RETURN TRUE;
  END IF;
  CASE p_type
    WHEN 'person'      THEN SELECT owner_id INTO v_owner_id FROM people WHERE id = p_id;
    WHEN 'place'       THEN SELECT owner_id INTO v_owner_id FROM places WHERE id = p_id;
    WHEN 'quest'       THEN SELECT owner_id INTO v_owner_id FROM quests WHERE id = p_id;
    WHEN 'note'        THEN SELECT owner_id INTO v_owner_id FROM notes WHERE id = p_id;
    WHEN 'achievement' THEN SELECT owner_id INTO v_owner_id FROM achievements WHERE id = p_id;
    ELSE RETURN FALSE;   -- enemy, historic_event: GM only
  END CASE;
  RETURN v_owner_id IS NOT NULL AND v_owner_id = auth.uid();
END;
$$;

-- Whether the caller may write this link. SECURITY INVOKER: "the image is
-- readable" and "the entity is visible" run under the caller's RLS. A link
-- grants no access, so it can never widen an image's audience; requiring a
-- readable image keeps players from tagging images they cannot see.
CREATE FUNCTION may_write_image_link(p_image_id UUID, p_type image_entity_type, p_id UUID, p_role image_link_role)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM images WHERE id = p_image_id) OR NOT entity_visible(p_type, p_id) THEN
    RETURN FALSE;
  END IF;
  IF p_role = 'depicts' THEN
    -- A tag belongs to the image: its owner (or a GM) tags it.
    RETURN EXISTS (SELECT 1 FROM images WHERE id = p_image_id AND (owner_id = auth.uid() OR is_gm()));
  END IF;
  -- Display roles and maps belong to the entity.
  RETURN may_update_entity(p_type, p_id);
END;
$$;

REVOKE ALL ON FUNCTION entity_visible(image_entity_type, UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION may_update_entity(image_entity_type, UUID) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION may_write_image_link(UUID, image_entity_type, UUID, image_link_role) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION entity_visible(image_entity_type, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION may_update_entity(image_entity_type, UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION may_write_image_link(UUID, image_entity_type, UUID, image_link_role) TO authenticated;

-- ============================================================================
-- LINK INTEGRITY
-- ============================================================================

-- Stands in for the foreign key a polymorphic column cannot have. SECURITY
-- DEFINER: existence is checked regardless of who can see the entity; the
-- policies decide visibility separately.
CREATE FUNCTION image_links_entity_exists()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_exists BOOLEAN;
BEGIN
  CASE NEW.entity_type
    WHEN 'person'         THEN v_exists := EXISTS (SELECT 1 FROM people WHERE id = NEW.entity_id);
    WHEN 'place'          THEN v_exists := EXISTS (SELECT 1 FROM places WHERE id = NEW.entity_id);
    WHEN 'quest'          THEN v_exists := EXISTS (SELECT 1 FROM quests WHERE id = NEW.entity_id);
    WHEN 'note'           THEN v_exists := EXISTS (SELECT 1 FROM notes WHERE id = NEW.entity_id);
    WHEN 'enemy'          THEN v_exists := EXISTS (SELECT 1 FROM enemies WHERE id = NEW.entity_id);
    WHEN 'achievement'    THEN v_exists := EXISTS (SELECT 1 FROM achievements WHERE id = NEW.entity_id);
    WHEN 'historic_event' THEN v_exists := EXISTS (SELECT 1 FROM historic_events WHERE id = NEW.entity_id);
    ELSE v_exists := FALSE;
  END CASE;
  IF NOT v_exists THEN
    RAISE EXCEPTION 'No % with id %', NEW.entity_type, NEW.entity_id USING ERRCODE = 'foreign_key_violation';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER image_links_entity_exists
  BEFORE INSERT OR UPDATE ON image_links
  FOR EACH ROW EXECUTE FUNCTION image_links_entity_exists();

-- Deleting an entity removes its links; the images stay (findable in the
-- gallery, reusable). Trigger argument: the entity type. SECURITY DEFINER,
-- since the links may belong to images the deleting user cannot see.
CREATE FUNCTION remove_image_links()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  DELETE FROM image_links
  WHERE entity_type = TG_ARGV[0]::image_entity_type AND entity_id = OLD.id;
  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION image_links_entity_exists() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION remove_image_links() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER people_remove_image_links
  AFTER DELETE ON people
  FOR EACH ROW EXECUTE FUNCTION remove_image_links('person');
CREATE TRIGGER places_remove_image_links
  AFTER DELETE ON places
  FOR EACH ROW EXECUTE FUNCTION remove_image_links('place');
CREATE TRIGGER quests_remove_image_links
  AFTER DELETE ON quests
  FOR EACH ROW EXECUTE FUNCTION remove_image_links('quest');
CREATE TRIGGER notes_remove_image_links
  AFTER DELETE ON notes
  FOR EACH ROW EXECUTE FUNCTION remove_image_links('note');
CREATE TRIGGER enemies_remove_image_links
  AFTER DELETE ON enemies
  FOR EACH ROW EXECUTE FUNCTION remove_image_links('enemy');
CREATE TRIGGER achievements_remove_image_links
  AFTER DELETE ON achievements
  FOR EACH ROW EXECUTE FUNCTION remove_image_links('achievement');
CREATE TRIGGER historic_events_remove_image_links
  AFTER DELETE ON historic_events
  FOR EACH ROW EXECUTE FUNCTION remove_image_links('historic_event');

-- ============================================================================
-- RLS: IMAGES
-- ============================================================================

ALTER TABLE images ENABLE ROW LEVEL SECURITY;

CREATE POLICY images_select_policy ON images
  FOR SELECT
  TO authenticated
  USING (
    owner_id = auth.uid() OR
    is_gm() OR
    EXISTS (
      SELECT 1 FROM document_access
      WHERE entity_type = 'image'
      AND entity_id = images.id
      AND user_id = auth.uid()
    )
  );

-- A fight's map is shared space, as combat_maps is (014).
CREATE POLICY images_combat_map_read ON images
  FOR SELECT
  TO authenticated
  USING (EXISTS (SELECT 1 FROM combat_maps WHERE combat_maps.image_id = images.id));

-- Calls is_assistant() directly, so assistant_schema() lists the table.
CREATE POLICY images_assistant_read ON images
  FOR SELECT TO authenticated USING ((SELECT is_assistant()));

-- Any signed-in user uploads; owner_id defaults to the caller.
CREATE POLICY images_insert_policy ON images
  FOR INSERT
  TO authenticated
  WITH CHECK (owner_id = auth.uid());

CREATE POLICY images_update_policy ON images
  FOR UPDATE
  TO authenticated
  USING (owner_id = auth.uid() OR is_gm())
  WITH CHECK (owner_id = auth.uid() OR is_gm());

CREATE POLICY images_delete_policy ON images
  FOR DELETE
  TO authenticated
  USING (owner_id = auth.uid() OR is_gm());

-- ============================================================================
-- RLS: IMAGE LINKS
-- ============================================================================

ALTER TABLE image_links ENABLE ROW LEVEL SECURITY;

-- Both ends visible. The images subquery is filtered by the images policies.
CREATE POLICY image_links_select_policy ON image_links
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (SELECT 1 FROM images WHERE images.id = image_links.image_id)
    AND entity_visible(entity_type, entity_id)
  );

CREATE POLICY image_links_assistant_read ON image_links
  FOR SELECT TO authenticated USING ((SELECT is_assistant()));

CREATE POLICY image_links_insert_policy ON image_links
  FOR INSERT
  TO authenticated
  WITH CHECK (may_write_image_link(image_id, entity_type, entity_id, role));

CREATE POLICY image_links_update_policy ON image_links
  FOR UPDATE
  TO authenticated
  USING (may_write_image_link(image_id, entity_type, entity_id, role))
  WITH CHECK (may_write_image_link(image_id, entity_type, entity_id, role));

CREATE POLICY image_links_delete_policy ON image_links
  FOR DELETE
  TO authenticated
  USING (may_write_image_link(image_id, entity_type, entity_id, role));

-- ============================================================================
-- RLS: IMAGE MAP SETTINGS
-- ============================================================================

ALTER TABLE image_map_settings ENABLE ROW LEVEL SECURITY;

-- Readable with its image (which includes every fight's map).
CREATE POLICY image_map_settings_select_policy ON image_map_settings
  FOR SELECT
  TO authenticated
  USING (EXISTS (SELECT 1 FROM images WHERE images.id = image_map_settings.image_id));

CREATE POLICY image_map_settings_assistant_read ON image_map_settings
  FOR SELECT TO authenticated USING ((SELECT is_assistant()));

-- Combat maps are GM-written (014).
CREATE POLICY image_map_settings_gm_insert ON image_map_settings
  FOR INSERT TO authenticated WITH CHECK ((SELECT is_gm()));
CREATE POLICY image_map_settings_gm_update ON image_map_settings
  FOR UPDATE TO authenticated USING ((SELECT is_gm())) WITH CHECK ((SELECT is_gm()));
CREATE POLICY image_map_settings_gm_delete ON image_map_settings
  FOR DELETE TO authenticated USING ((SELECT is_gm()));

-- ============================================================================
-- RLS: THE ASSISTANT READS, WRITES NOTHING
-- ============================================================================

-- RESTRICTIVE, as in 013: ANDed with the policies above, so owning a draft
-- person cannot let the assistant set its portrait.
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['images', 'image_links', 'image_map_settings'] LOOP
    EXECUTE format(
      'CREATE POLICY %I ON %I AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK ((SELECT NOT is_assistant()))',
      t || '_assistant_no_insert', t);
    EXECUTE format(
      'CREATE POLICY %I ON %I AS RESTRICTIVE FOR UPDATE TO authenticated USING ((SELECT NOT is_assistant()))',
      t || '_assistant_no_update', t);
    EXECUTE format(
      'CREATE POLICY %I ON %I AS RESTRICTIVE FOR DELETE TO authenticated USING ((SELECT NOT is_assistant()))',
      t || '_assistant_no_delete', t);
  END LOOP;
END;
$$;

-- ============================================================================
-- DISPLAY IMAGES
-- ============================================================================

-- An entity's portrait, banner, cover and icon, for list views to fetch in
-- one query. security_invoker: the RLS of images and image_links applies, so
-- a display image hidden from the viewer is simply missing.
CREATE VIEW entity_display_images
WITH (security_invoker = true)
AS
  SELECT l.entity_type, l.entity_id, l.role, l.image_id, i.storage_path, i.width, i.height
  FROM image_links l
  JOIN images i ON i.id = l.image_id
  WHERE l.role IN ('portrait', 'banner', 'cover', 'icon');

REVOKE ALL ON entity_display_images FROM anon;
GRANT SELECT ON entity_display_images TO authenticated;

-- ============================================================================
-- SHARING
-- ============================================================================

-- Add the image case so non-GM owners can share their images through the
-- document_access policies. CREATE OR REPLACE resets the function's settings,
-- so the search_path pinned in 007 is repeated here. `scene` stays until the
-- scenes table is dropped.
CREATE OR REPLACE FUNCTION is_entity_owner(p_entity_type TEXT, p_entity_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_owner_id UUID;
BEGIN
  CASE p_entity_type
    WHEN 'person'         THEN SELECT owner_id INTO v_owner_id FROM people WHERE id = p_entity_id;
    WHEN 'place'          THEN SELECT owner_id INTO v_owner_id FROM places WHERE id = p_entity_id;
    WHEN 'quest'          THEN SELECT owner_id INTO v_owner_id FROM quests WHERE id = p_entity_id;
    WHEN 'project'        THEN SELECT owner_id INTO v_owner_id FROM projects WHERE id = p_entity_id;
    WHEN 'achievement'    THEN SELECT owner_id INTO v_owner_id FROM achievements WHERE id = p_entity_id;
    WHEN 'inventory'      THEN SELECT owner_id INTO v_owner_id FROM inventory WHERE id = p_entity_id;
    WHEN 'note'           THEN SELECT owner_id INTO v_owner_id FROM notes WHERE id = p_entity_id;
    WHEN 'flow'           THEN SELECT owner_id INTO v_owner_id FROM flows WHERE id = p_entity_id;
    WHEN 'roll'           THEN SELECT owner_id INTO v_owner_id FROM rolls WHERE id = p_entity_id;
    WHEN 'info_box'       THEN SELECT owner_id INTO v_owner_id FROM info_boxes WHERE id = p_entity_id;
    WHEN 'scene'          THEN SELECT owner_id INTO v_owner_id FROM scenes WHERE id = p_entity_id;
    WHEN 'image'          THEN SELECT owner_id INTO v_owner_id FROM images WHERE id = p_entity_id;
    ELSE RETURN FALSE;
  END CASE;
  RETURN v_owner_id IS NOT NULL AND v_owner_id = auth.uid();
END;
$$;

-- The owner of an entity that can have images, whoever asks. Only for the
-- SECURITY DEFINER functions below; not callable by clients.
CREATE FUNCTION entity_owner_id(p_type image_entity_type, p_id UUID)
RETURNS UUID
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  CASE p_type
    WHEN 'person'         THEN RETURN (SELECT owner_id FROM people WHERE id = p_id);
    WHEN 'place'          THEN RETURN (SELECT owner_id FROM places WHERE id = p_id);
    WHEN 'quest'          THEN RETURN (SELECT owner_id FROM quests WHERE id = p_id);
    WHEN 'note'           THEN RETURN (SELECT owner_id FROM notes WHERE id = p_id);
    WHEN 'enemy'          THEN RETURN (SELECT owner_id FROM enemies WHERE id = p_id);
    WHEN 'achievement'    THEN RETURN (SELECT owner_id FROM achievements WHERE id = p_id);
    WHEN 'historic_event' THEN RETURN (SELECT owner_id FROM historic_events WHERE id = p_id);
    ELSE RETURN NULL;
  END CASE;
END;
$$;

REVOKE ALL ON FUNCTION entity_owner_id(image_entity_type, UUID) FROM PUBLIC, anon, authenticated;

-- Whether p_user sees p_image_id as a display image of an entity other than
-- the given one: through a document_access row on that entity, or as its
-- owner. set_entity_access() keeps such a user's access to the image when
-- revoking the given entity. Answers only GMs and the image's owner, the
-- callers who may share the image; FALSE for anyone else.
CREATE FUNCTION image_displayed_elsewhere(p_image_id UUID, p_user UUID, p_entity_type TEXT, p_entity_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NOT (is_gm() OR is_entity_owner('image', p_image_id)) THEN
    RETURN FALSE;
  END IF;
  RETURN EXISTS (
    SELECT 1 FROM image_links l
    WHERE l.image_id = p_image_id
    AND l.role IN ('portrait', 'banner', 'cover', 'icon')
    AND NOT (l.entity_type::TEXT = p_entity_type AND l.entity_id = p_entity_id)
    AND (
      EXISTS (
        SELECT 1 FROM document_access a
        WHERE a.entity_type = l.entity_type::TEXT
        AND a.entity_id = l.entity_id
        AND a.user_id = p_user
      )
      OR entity_owner_id(l.entity_type, l.entity_id) = p_user
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION image_displayed_elsewhere(UUID, UUID, TEXT, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION image_displayed_elsewhere(UUID, UUID, TEXT, UUID) TO authenticated;

-- Everywhere an image is used, including links to entities the caller cannot
-- see and fights that show it as their map (entity_type 'combat_session'),
-- so deleting it never surprises. For GMs and the image's owner, who may
-- delete it; nothing for anyone else. Hidden entities come back by id only:
-- the app names what the caller can see and describes the rest by kind.
CREATE FUNCTION image_usages(p_image_id UUID)
RETURNS TABLE (entity_type TEXT, entity_id UUID, role TEXT)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NOT (is_gm() OR is_entity_owner('image', p_image_id)) THEN
    RETURN;
  END IF;
  RETURN QUERY
    SELECT l.entity_type::TEXT, l.entity_id, l.role::TEXT
    FROM image_links l
    WHERE l.image_id = p_image_id
    UNION ALL
    SELECT 'combat_session', m.combat_session_id, 'map'
    FROM combat_maps m
    WHERE m.image_id = p_image_id;
END;
$$;

REVOKE ALL ON FUNCTION image_usages(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION image_usages(UUID) TO authenticated;

-- Sharing follows the entity. Replaces an entity's document_access rows with
-- p_user_ids and applies the same grants and revokes to its display images
-- (portrait, banner, cover, icon) that the caller may share: GM, or the
-- image's owner. Other display images are skipped, never an error. Only the
-- change carries over: users newly added to the entity are granted on the
-- images, users removed from it are revoked, users kept in the list are left
-- alone. So a display image unshared on its own stays unshared through later
-- saves, until that user loses and regains the entity. A new display image
-- gets the entity's current access from copy_entity_access_to_image().
--
-- SECURITY INVOKER: the document_access policies decide, as for the old
-- client-side delete and insert. entity_type is compared as text, so types
-- without display images (flow, project, inventory, ...) work the same.
-- The caller filters GMs and the owner out of p_user_ids; this stores what
-- it is given. A caller who may not share the entity is refused by RLS when a
-- row is to be inserted; with an empty list it is a silent no-op (RLS hides
-- the rows from the delete). Returns the entity types whose rows changed, to
-- broadcast.
CREATE FUNCTION set_entity_access(p_entity_type TEXT, p_entity_id UUID, p_user_ids UUID[])
RETURNS TEXT[]
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_users   UUID[] := COALESCE(p_user_ids, '{}');
  v_revoked UUID[];
  v_granted UUID[];
  v_images  UUID[];
  v_changed BIGINT := 0;
  v_rows    BIGINT;
BEGIN
  WITH revoked AS (
    DELETE FROM document_access
    WHERE entity_type = p_entity_type
    AND entity_id = p_entity_id
    AND user_id <> ALL (v_users)
    RETURNING user_id
  )
  SELECT COALESCE(array_agg(user_id), '{}') INTO v_revoked FROM revoked;

  -- RETURNING yields only the rows actually inserted: a kept user conflicts
  -- and counts as neither revoked nor granted.
  WITH granted AS (
    INSERT INTO document_access (entity_type, entity_id, user_id)
    SELECT DISTINCT p_entity_type, p_entity_id, u FROM unnest(v_users) AS u
    ON CONFLICT (entity_type, entity_id, user_id) DO NOTHING
    RETURNING user_id
  )
  SELECT COALESCE(array_agg(user_id), '{}') INTO v_granted FROM granted;

  SELECT COALESCE(array_agg(DISTINCT l.image_id), '{}') INTO v_images
  FROM image_links l
  WHERE l.entity_type::TEXT = p_entity_type
  AND l.entity_id = p_entity_id
  AND l.role IN ('portrait', 'banner', 'cover', 'icon')
  AND (is_gm() OR is_entity_owner('image', l.image_id));

  IF cardinality(v_images) > 0 THEN
    -- A user who still sees the image as the display image of another
    -- entity keeps it (one image reused as two portraits).
    DELETE FROM document_access d
    WHERE d.entity_type = 'image'
    AND d.entity_id = ANY (v_images)
    AND d.user_id = ANY (v_revoked)
    AND NOT image_displayed_elsewhere(d.entity_id, d.user_id, p_entity_type, p_entity_id);
    GET DIAGNOSTICS v_rows = ROW_COUNT;
    v_changed := v_rows;

    INSERT INTO document_access (entity_type, entity_id, user_id)
    SELECT DISTINCT 'image', i, u FROM unnest(v_images) AS i CROSS JOIN unnest(v_granted) AS u
    ON CONFLICT (entity_type, entity_id, user_id) DO NOTHING;
    GET DIAGNOSTICS v_rows = ROW_COUNT;
    v_changed := v_changed + v_rows;
  END IF;

  IF v_changed > 0 THEN
    RETURN ARRAY[p_entity_type, 'image'];
  END IF;
  RETURN ARRAY[p_entity_type];
END;
$$;

-- Setting a display image copies the entity's current access onto it, where
-- the caller may share the image (GM or its owner); otherwise nothing.
-- Who sees an entity is its document_access rows plus its owner, who has no
-- row: an entity owner who does not own the image (a GM set the portrait of
-- a player's person) gets one, as migrate_legacy_images() does.
-- Adds only: users the image was already shared with keep it.
CREATE FUNCTION copy_entity_access_to_image(p_entity_type TEXT, p_entity_id UUID, p_image_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_entity_owner UUID;
BEGIN
  IF NOT (is_gm() OR is_entity_owner('image', p_image_id)) THEN
    RETURN;
  END IF;

  INSERT INTO document_access (entity_type, entity_id, user_id)
  SELECT 'image', p_image_id, a.user_id
  FROM document_access a
  WHERE a.entity_type = p_entity_type
  AND a.entity_id = p_entity_id
  ON CONFLICT (entity_type, entity_id, user_id) DO NOTHING;

  -- Under the caller's RLS: a GM reads every owner, and an image owner who
  -- cannot see the entity's owner is that owner or sets nothing for others.
  CASE p_entity_type
    WHEN 'person'      THEN SELECT owner_id INTO v_entity_owner FROM people WHERE id = p_entity_id;
    WHEN 'place'       THEN SELECT owner_id INTO v_entity_owner FROM places WHERE id = p_entity_id;
    WHEN 'quest'       THEN SELECT owner_id INTO v_entity_owner FROM quests WHERE id = p_entity_id;
    WHEN 'note'        THEN SELECT owner_id INTO v_entity_owner FROM notes WHERE id = p_entity_id;
    WHEN 'achievement' THEN SELECT owner_id INTO v_entity_owner FROM achievements WHERE id = p_entity_id;
    ELSE v_entity_owner := NULL;   -- enemies and historic events are GM-only
  END CASE;

  IF v_entity_owner IS NOT NULL
     AND v_entity_owner IS DISTINCT FROM (SELECT owner_id FROM images WHERE id = p_image_id) THEN
    INSERT INTO document_access (entity_type, entity_id, user_id)
    VALUES ('image', p_image_id, v_entity_owner)
    ON CONFLICT (entity_type, entity_id, user_id) DO NOTHING;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION set_entity_access(TEXT, UUID, UUID[]) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION copy_entity_access_to_image(TEXT, UUID, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION set_entity_access(TEXT, UUID, UUID[]) TO authenticated;
GRANT EXECUTE ON FUNCTION copy_entity_access_to_image(TEXT, UUID, UUID) TO authenticated;

-- ============================================================================
-- MENTIONS FROM images.caption
-- ============================================================================

ALTER TABLE mentions DROP CONSTRAINT mentions_source_type_check;
ALTER TABLE mentions ADD CONSTRAINT mentions_source_type_check
  CHECK (source_type IN ('achievement', 'enemy', 'historic_event', 'image', 'info_box', 'note', 'person', 'quest', 'rule'));

-- Same as 022, with the image case: a caption's mentions are visible to
-- whoever can see the image.
CREATE OR REPLACE FUNCTION mention_source_visible(p_source_type TEXT, p_source_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SET search_path = public, pg_temp
AS $$
BEGIN
  CASE p_source_type
    WHEN 'achievement'    THEN RETURN EXISTS (SELECT 1 FROM achievements WHERE id = p_source_id);
    WHEN 'enemy'          THEN RETURN EXISTS (SELECT 1 FROM enemies WHERE id = p_source_id);
    WHEN 'historic_event' THEN RETURN EXISTS (SELECT 1 FROM historic_events WHERE id = p_source_id);
    WHEN 'image'          THEN RETURN EXISTS (SELECT 1 FROM images WHERE id = p_source_id);
    WHEN 'info_box'       THEN RETURN EXISTS (SELECT 1 FROM info_boxes WHERE id = p_source_id);
    WHEN 'note'           THEN RETURN EXISTS (SELECT 1 FROM notes WHERE id = p_source_id);
    WHEN 'person'         THEN RETURN EXISTS (SELECT 1 FROM people WHERE id = p_source_id);
    WHEN 'quest'          THEN RETURN EXISTS (SELECT 1 FROM quests WHERE id = p_source_id);
    WHEN 'rule'           THEN RETURN EXISTS (SELECT 1 FROM rules WHERE id = p_source_id);
    ELSE RETURN FALSE;
  END CASE;
END;
$$;

CREATE TRIGGER images_mentions
  AFTER INSERT OR UPDATE OR DELETE ON images
  FOR EACH ROW EXECUTE FUNCTION rebuild_mentions('image', 'caption');

-- ============================================================================
-- STORAGE: images/<image id>/… belongs to the image's owner
-- ============================================================================

-- In every tenant bucket (026). Inside the subqueries the object path must be
-- written objects.name (see 006). The bucket is public; the SELECT policy is
-- what the storage API needs to replace or remove an object, so it is given
-- to the same users as the write policies.
CREATE POLICY "Users can read image files"
ON storage.objects FOR SELECT TO authenticated
USING (
  split_part(name, '/', 1) = 'images'
  AND bucket_id IN (SELECT tenant FROM public.rules_config)
  AND EXISTS (
    SELECT 1 FROM public.images i
    WHERE i.id::text = split_part(objects.name, '/', 2)
    AND (i.owner_id = auth.uid() OR public.is_gm())
  )
);

CREATE POLICY "Users can upload image files"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (
  split_part(name, '/', 1) = 'images'
  AND bucket_id IN (SELECT tenant FROM public.rules_config)
  AND EXISTS (
    SELECT 1 FROM public.images i
    WHERE i.id::text = split_part(objects.name, '/', 2)
    AND (i.owner_id = auth.uid() OR public.is_gm())
  )
);

CREATE POLICY "Users can update image files"
ON storage.objects FOR UPDATE TO authenticated
USING (
  split_part(name, '/', 1) = 'images'
  AND bucket_id IN (SELECT tenant FROM public.rules_config)
  AND EXISTS (
    SELECT 1 FROM public.images i
    WHERE i.id::text = split_part(objects.name, '/', 2)
    AND (i.owner_id = auth.uid() OR public.is_gm())
  )
)
WITH CHECK (
  split_part(name, '/', 1) = 'images'
  AND bucket_id IN (SELECT tenant FROM public.rules_config)
  AND EXISTS (
    SELECT 1 FROM public.images i
    WHERE i.id::text = split_part(objects.name, '/', 2)
    AND (i.owner_id = auth.uid() OR public.is_gm())
  )
);

CREATE POLICY "Users can delete image files"
ON storage.objects FOR DELETE TO authenticated
USING (
  split_part(name, '/', 1) = 'images'
  AND bucket_id IN (SELECT tenant FROM public.rules_config)
  AND EXISTS (
    SELECT 1 FROM public.images i
    WHERE i.id::text = split_part(objects.name, '/', 2)
    AND (i.owner_id = auth.uid() OR public.is_gm())
  )
);

-- ============================================================================
-- REALTIME
-- ============================================================================

ALTER PUBLICATION supabase_realtime ADD TABLE images, image_links, image_map_settings;

-- ============================================================================
-- FOR CLAUDE (assistant_schema)
-- ============================================================================

COMMENT ON TABLE images IS 'Every uploaded image: scenes, portraits, banners, place pictures, combat maps, icons. Who or what an image shows is in image_links. caption is Markdown and may mention entities.';
COMMENT ON COLUMN images.kind IS 'scene (a moment in the story), portrait, banner, location (a place picture), combat_map, icon (achievement icon) or other.';
COMMENT ON COLUMN images.storage_path IS 'Path of the file in the storage bucket.';
COMMENT ON COLUMN images.in_game_day IS 'In-game date the image shows, as a day number; in_game_precision says whether day, month or year is known.';
COMMENT ON TABLE image_links IS 'Tags an image with an entity (entity_type + entity_id), or makes it that entity''s display image. Find every image of someone by entity_type and entity_id.';
COMMENT ON COLUMN image_links.entity_type IS 'person, place, quest, note, enemy, achievement or historic_event: the table the entity_id is in (people, places, quests, notes, enemies, achievements, historic_events).';
COMMENT ON COLUMN image_links.role IS 'depicts: the image shows the entity (a tag). portrait, banner, cover, icon: the entity''s display image (one each per entity). map: a map of the place.';
COMMENT ON TABLE image_map_settings IS 'The square grid laid over a combat-map image (grid_size in image pixels).';

-- ============================================================================
-- DATA MIGRATION: old image columns and scenes become images and links
-- ============================================================================

-- | source                         | image kind              | link                       |
-- | scenes (+ scene_people)        | scene, same id          | depicts per person         |
-- | people.image                   | portrait                | portrait                   |
-- | people.banner                  | banner                  | banner                     |
-- | places.image                   | location                | cover                      |
-- | achievements.icon              | icon                    | icon                       |
-- | enemies.image                  | portrait                | cover                      |
-- | combat_maps.image              | combat_map, size copied | none; grid and image_id    |
--
-- One image per distinct storage path; a path used twice gets one link per
-- use, and its kind and owner come from the use that ranks first (scene >
-- portrait > banner > location > icon > combat_map). The owner is the
-- entity's owner; combat sessions have no owner, so a map belongs to a GM.
-- Display images of people, places and achievements get a copy of their
-- entity's document_access rows, and an entity owner who does not own the
-- image (a path shared between owners) gets a row too, so players see the
-- images they see today; enemy images and maps get none. Scene sharing is
-- renamed to image sharing (same ids). Empty and NULL paths are skipped, and
-- a scene whose upload never
-- completed (image = '') is left alone with its sharing.
--
-- Idempotent: what already exists (an image by path or scene id, a link, an
-- access row, a map's settings) is skipped, so a second run changes nothing.
-- It ends with count checks that raise, so a bad run rolls the migration back.
CREATE FUNCTION migrate_legacy_images()
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_gm      UUID;
  v_paths   BIGINT;
  v_images  BIGINT;
  v_missing BIGINT;
BEGIN
  SELECT r.user_id INTO v_gm
  FROM user_roles r JOIN users u ON u.id = r.user_id
  WHERE r.role = 'gm'
  ORDER BY u.created_at NULLS LAST, r.user_id
  LIMIT 1;

  -- Every non-scene use of a path. rank orders the uses of one path.
  CREATE TEMP TABLE legacy_image_refs ON COMMIT DROP AS
    SELECT image AS path, 'portrait'::image_kind AS kind, 2 AS rank, 1 AS source,
           'person'::image_entity_type AS entity_type, id AS entity_id, 'portrait'::image_link_role AS role,
           owner_id, TRUE AS shared, NULL::INTEGER AS width, NULL::INTEGER AS height
    FROM people WHERE image <> ''
    UNION ALL
    SELECT image, 'portrait', 2, 2, 'enemy', id, 'cover', owner_id, FALSE, NULL, NULL
    FROM enemies WHERE image <> ''
    UNION ALL
    SELECT banner, 'banner', 3, 3, 'person', id, 'banner', owner_id, TRUE, NULL, NULL
    FROM people WHERE banner <> ''
    UNION ALL
    SELECT image, 'location', 4, 4, 'place', id, 'cover', owner_id, TRUE, NULL, NULL
    FROM places WHERE image <> ''
    UNION ALL
    SELECT icon, 'icon', 5, 5, 'achievement', id, 'icon', owner_id, TRUE, NULL, NULL
    FROM achievements WHERE icon <> ''
    UNION ALL
    SELECT image, 'combat_map', 6, 6, NULL, id, NULL, v_gm, FALSE, image_width, image_height
    FROM combat_maps WHERE image <> '';

  -- Scenes first: they keep their id and rank above every other use.
  INSERT INTO images (id, storage_path, kind, caption, owner_id, created_at, modified_at)
  SELECT s.id, s.image, 'scene', s.caption, s.owner_id, COALESCE(s.created_at, NOW()), COALESCE(s.created_at, NOW())
  FROM scenes s
  WHERE s.image <> ''
  ON CONFLICT (id) DO NOTHING;

  -- One image per path not migrated yet, from its first-ranked use.
  INSERT INTO images (storage_path, kind, owner_id, width, height)
  SELECT DISTINCT ON (r.path) r.path, r.kind, r.owner_id,
         max(r.width) OVER (PARTITION BY r.path), max(r.height) OVER (PARTITION BY r.path)
  FROM pg_temp.legacy_image_refs r
  WHERE NOT EXISTS (SELECT 1 FROM images i WHERE i.storage_path = r.path)
  ORDER BY r.path, r.rank, r.source, r.entity_id;

  -- Links: display roles, and scene tags.
  INSERT INTO image_links (image_id, entity_type, entity_id, role)
  SELECT i.id, r.entity_type, r.entity_id, r.role
  FROM pg_temp.legacy_image_refs r
  JOIN images i ON i.storage_path = r.path
  WHERE r.entity_type IS NOT NULL
  ON CONFLICT DO NOTHING;

  INSERT INTO image_links (image_id, entity_type, entity_id, role)
  SELECT sp.scene_id, 'person', sp.person_id, 'depicts'
  FROM scene_people sp
  JOIN images i ON i.id = sp.scene_id
  ON CONFLICT DO NOTHING;

  -- Display images are shared like their entity. Who sees an entity is its
  -- document_access rows plus its owner, who has none: when a path is shared
  -- with an entity of another owner, that owner needs a row of their own.
  CREATE TEMP TABLE legacy_image_readers ON COMMIT DROP AS
    SELECT i.id AS image_id, a.user_id
    FROM pg_temp.legacy_image_refs r
    JOIN images i ON i.storage_path = r.path
    JOIN document_access a ON a.entity_type = r.entity_type::TEXT AND a.entity_id = r.entity_id
    WHERE r.shared
    UNION
    SELECT i.id, r.owner_id
    FROM pg_temp.legacy_image_refs r
    JOIN images i ON i.storage_path = r.path
    WHERE r.shared AND r.owner_id IS NOT NULL AND r.owner_id IS DISTINCT FROM i.owner_id;

  INSERT INTO document_access (entity_type, entity_id, user_id)
  SELECT 'image', image_id, user_id
  FROM pg_temp.legacy_image_readers
  ON CONFLICT (entity_type, entity_id, user_id) DO NOTHING;

  -- Scene sharing becomes image sharing.
  DELETE FROM document_access d
  WHERE d.entity_type = 'scene'
  AND EXISTS (SELECT 1 FROM images i WHERE i.id = d.entity_id)
  AND EXISTS (SELECT 1 FROM document_access x
              WHERE x.entity_type = 'image' AND x.entity_id = d.entity_id AND x.user_id = d.user_id);
  UPDATE document_access d SET entity_type = 'image'
  WHERE d.entity_type = 'scene'
  AND EXISTS (SELECT 1 FROM images i WHERE i.id = d.entity_id);

  -- Combat maps: the grid moves to the image, the map points at it.
  INSERT INTO image_map_settings (image_id, grid_enabled, grid_size, grid_offset_x, grid_offset_y, updated_at)
  SELECT DISTINCT ON (i.id) i.id, m.grid_enabled, m.grid_size, m.grid_offset_x, m.grid_offset_y, m.updated_at
  FROM combat_maps m
  JOIN images i ON i.storage_path = m.image
  WHERE m.image <> ''
  ORDER BY i.id, m.updated_at DESC
  ON CONFLICT (image_id) DO NOTHING;

  UPDATE combat_maps m SET image_id = i.id
  FROM images i
  WHERE i.storage_path = m.image AND m.image <> '' AND m.image_id IS NULL;

  -- ── Count checks ──────────────────────────────────────────────────────────
  SELECT count(DISTINCT p) INTO v_paths
  FROM (SELECT path AS p FROM pg_temp.legacy_image_refs
        UNION ALL SELECT image FROM scenes WHERE image <> '') x;
  SELECT count(*) INTO v_images
  FROM images
  WHERE storage_path IN (SELECT path FROM pg_temp.legacy_image_refs UNION SELECT image FROM scenes WHERE image <> '');
  IF v_paths <> v_images THEN
    RAISE EXCEPTION 'migrate_legacy_images: % distinct legacy paths, but % images for them', v_paths, v_images;
  END IF;

  SELECT count(*) INTO v_missing
  FROM scenes s
  WHERE s.image <> '' AND NOT EXISTS (SELECT 1 FROM images i WHERE i.id = s.id AND i.storage_path = s.image);
  IF v_missing > 0 THEN
    RAISE EXCEPTION 'migrate_legacy_images: % scenes without their image', v_missing;
  END IF;

  SELECT count(*) INTO v_missing
  FROM pg_temp.legacy_image_refs r
  WHERE r.entity_type IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM image_links l JOIN images i ON i.id = l.image_id
                  WHERE i.storage_path = r.path AND l.entity_type = r.entity_type
                  AND l.entity_id = r.entity_id AND l.role = r.role);
  IF v_missing > 0 THEN
    RAISE EXCEPTION 'migrate_legacy_images: % legacy image references without a link', v_missing;
  END IF;

  SELECT count(*) INTO v_missing
  FROM scene_people sp
  JOIN images i ON i.id = sp.scene_id
  WHERE NOT EXISTS (SELECT 1 FROM image_links l
                    WHERE l.image_id = sp.scene_id AND l.entity_type = 'person'
                    AND l.entity_id = sp.person_id AND l.role = 'depicts');
  IF v_missing > 0 THEN
    RAISE EXCEPTION 'migrate_legacy_images: % scene people without a depicts link', v_missing;
  END IF;

  SELECT count(*) INTO v_missing
  FROM pg_temp.legacy_image_readers x
  WHERE NOT EXISTS (SELECT 1 FROM document_access a
                    WHERE a.entity_type = 'image' AND a.entity_id = x.image_id AND a.user_id = x.user_id);
  IF v_missing > 0 THEN
    RAISE EXCEPTION 'migrate_legacy_images: % entity readers (access rows, other owners) not carried over to their image', v_missing;
  END IF;

  SELECT count(*) INTO v_missing
  FROM document_access d
  WHERE d.entity_type = 'scene' AND EXISTS (SELECT 1 FROM images i WHERE i.id = d.entity_id);
  IF v_missing > 0 THEN
    RAISE EXCEPTION 'migrate_legacy_images: % scene access rows not renamed', v_missing;
  END IF;

  SELECT count(*) INTO v_missing
  FROM combat_maps m
  WHERE m.image <> ''
  AND (m.image_id IS NULL OR NOT EXISTS (SELECT 1 FROM image_map_settings s WHERE s.image_id = m.image_id));
  IF v_missing > 0 THEN
    RAISE EXCEPTION 'migrate_legacy_images: % combat maps without their image or grid', v_missing;
  END IF;

  DROP TABLE pg_temp.legacy_image_refs, pg_temp.legacy_image_readers;
END;
$$;

REVOKE ALL ON FUNCTION migrate_legacy_images() FROM PUBLIC, anon, authenticated;

SELECT migrate_legacy_images();

-- ============================================================================
-- set_display_image(): replace an entity's portrait / banner / cover / icon
-- ============================================================================
-- One call, so a failure part-way (the new link refused, the access copy
-- failing) rolls the old link back instead of leaving the entity without a
-- display image. SECURITY INVOKER: image_links RLS applies. A unique violation
-- (a display link the caller cannot see, set by a GM) is not caught: the
-- client turns SQLSTATE 23505 into its message.

CREATE FUNCTION set_display_image(p_entity_type TEXT, p_entity_id UUID, p_role TEXT, p_image_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF p_role IS NULL OR p_role NOT IN ('portrait', 'banner', 'cover', 'icon') THEN
    RAISE EXCEPTION 'set_display_image: % is not a display role', p_role;
  END IF;

  DELETE FROM image_links
  WHERE entity_type = p_entity_type::image_entity_type
    AND entity_id = p_entity_id
    AND role = p_role::image_link_role;

  INSERT INTO image_links (image_id, entity_type, entity_id, role)
  VALUES (p_image_id, p_entity_type::image_entity_type, p_entity_id, p_role::image_link_role);

  PERFORM copy_entity_access_to_image(p_entity_type, p_entity_id, p_image_id);
END;
$$;

REVOKE ALL ON FUNCTION set_display_image(TEXT, UUID, TEXT, UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION set_display_image(TEXT, UUID, TEXT, UUID) TO authenticated;
