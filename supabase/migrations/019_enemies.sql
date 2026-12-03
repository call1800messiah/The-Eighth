-- Enemy library (#82): GM-only enemies with a stat block per game system.
--
-- * rules_config.enemy_schema lists a game system's stat block fields (see
--   libs/stat-blocks/types.ts). Null means the system has none yet; the app
--   says so instead of showing the library.
-- * enemies.stats holds the values, keyed by those fields. A variant
--   (parent_id set) stores only its overrides; the app and the MCP server
--   resolve it with mergeStats() from libs/stat-blocks. One level only.
-- * people.combat_stats takes what "create NPC from enemy" cannot put into
--   person_attributes or person_feats (attacks, GS, special rules, ...), in the
--   same shape. The person is a copy, not linked to the enemy.
-- * Enemies are visible to GMs and the assistant only. Players never read
--   the table; a mention of an enemy shows them the stored label.
-- * Enemies can be mentioned (`mention:enemy/<uuid>`), and their stats'
--   Markdown can mention others.
-- * The assistant creates enemies as drafts, which GMs publish or discard.

-- ============================================================================
-- STAT BLOCK SCHEMA
-- ============================================================================

ALTER TABLE rules_config ADD COLUMN enemy_schema JSONB;

COMMENT ON COLUMN rules_config.enemy_schema IS
  'The fields of an enemy stat block in this game system: {"fields": [{key, label, type, optional, values, category, repeat, fields}]}. Types: number, dice (e.g. 16+1W6), text, enum (one of values), tags (list of strings), rule_refs (list of {ruleId?, name}, rules of the given category), markdown, group (sub-record; a list of them, each with a unique id, if repeat). Keys matching an attribute short code (lep, aup, asp, rs, mr, ini) mean that attribute. Null: no enemy library for this system yet.';

-- DSA 4 (the-eighth). tde5 has no schema yet.
UPDATE rules_config SET enemy_schema = $json$
{
  "fields": [
    { "key": "ini", "label": "INI", "type": "dice" },
    { "key": "lep", "label": "LE", "type": "number" },
    { "key": "aup", "label": "AU", "type": "number" },
    { "key": "asp", "label": "AE", "type": "number", "optional": true },
    { "key": "rs", "label": "RS", "type": "number" },
    { "key": "mr", "label": "MR", "type": "number" },
    { "key": "gs", "label": "GS", "type": "text" },
    { "key": "gw", "label": "GW", "type": "number", "optional": true },
    { "key": "size", "label": "Größenklasse", "type": "text", "optional": true },
    { "key": "attacks", "label": "Angriffe", "type": "group", "repeat": true, "fields": [
      { "key": "name", "label": "Name", "type": "text" },
      { "key": "kind", "label": "Art", "type": "enum", "values": ["nah", "fern"] },
      { "key": "at", "label": "AT", "type": "number" },
      { "key": "pa", "label": "PA", "type": "number", "optional": true },
      { "key": "tp", "label": "TP", "type": "dice" },
      { "key": "notes", "label": "Anmerkungen", "type": "text", "optional": true }
    ]},
    { "key": "feats", "label": "Sonderfertigkeiten", "type": "rule_refs", "category": "feat" },
    { "key": "vulnerabilities", "label": "Verwundbarkeiten", "type": "tags" },
    { "key": "resistances", "label": "Resistenzen", "type": "tags" },
    { "key": "special", "label": "Besonderheiten", "type": "markdown" },
    { "key": "source", "label": "Quelle", "type": "text" }
  ]
}
$json$::JSONB
WHERE tenant = 'the-eighth';

-- ============================================================================
-- ENEMIES
-- ============================================================================

CREATE TABLE enemies (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name        TEXT NOT NULL CHECK (btrim(name) <> ''),
  image       TEXT,
  category    TEXT,
  -- A variant's base. RESTRICT: deleting a base means first deleting its
  -- variants or flattening them into standalone enemies, which the app asks.
  parent_id   UUID REFERENCES enemies(id) ON DELETE RESTRICT,
  stats       JSONB NOT NULL DEFAULT '{}' CHECK (jsonb_typeof(stats) = 'object'),
  status      entity_status NOT NULL DEFAULT 'published',
  owner_id    UUID REFERENCES users(id),
  created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  modified_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (parent_id IS DISTINCT FROM id)
);

CREATE INDEX idx_enemies_parent ON enemies(parent_id) WHERE parent_id IS NOT NULL;
CREATE INDEX idx_enemies_drafts ON enemies(created_at) WHERE status = 'draft';

-- DELETE payloads carry the whole row.
ALTER TABLE enemies REPLICA IDENTITY FULL;

-- Variants are one level deep, and modified_at follows every write.
-- SECURITY INVOKER: whoever may write enemies can read them all.
CREATE FUNCTION enemies_before_write()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.parent_id IS NOT NULL AND (TG_OP = 'INSERT' OR NEW.parent_id IS DISTINCT FROM OLD.parent_id) THEN
    IF EXISTS (SELECT 1 FROM enemies WHERE id = NEW.parent_id AND parent_id IS NOT NULL) THEN
      RAISE EXCEPTION 'A variant cannot have variants' USING ERRCODE = '23514';
    END IF;
    IF EXISTS (SELECT 1 FROM enemies WHERE parent_id = NEW.id) THEN
      RAISE EXCEPTION 'An enemy with variants cannot become a variant' USING ERRCODE = '23514';
    END IF;
  END IF;
  IF TG_OP = 'UPDATE' THEN
    NEW.modified_at := NOW();
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER enemies_before_write
  BEFORE INSERT OR UPDATE ON enemies
  FOR EACH ROW EXECUTE FUNCTION enemies_before_write();

ALTER TABLE people ADD COLUMN combat_stats JSONB CHECK (jsonb_typeof(combat_stats) = 'object');

-- ============================================================================
-- RLS: GMs and the assistant only
-- ============================================================================

ALTER TABLE enemies ENABLE ROW LEVEL SECURITY;

CREATE POLICY enemies_gm_all ON enemies
  FOR ALL TO authenticated
  USING ((SELECT is_gm())) WITH CHECK ((SELECT is_gm()));

-- Calls is_assistant() directly, so assistant_schema() lists the table.
CREATE POLICY enemies_assistant_read ON enemies
  FOR SELECT TO authenticated USING ((SELECT is_assistant()));

-- The assistant creates drafts as itself and touches only its own drafts,
-- which stay drafts (as for people, places and quests in 013).
CREATE POLICY enemies_assistant_insert ON enemies
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT is_assistant()) AND status = 'draft' AND owner_id = auth.uid());
CREATE POLICY enemies_assistant_update ON enemies
  FOR UPDATE TO authenticated
  USING ((SELECT is_assistant()) AND status = 'draft' AND owner_id = auth.uid())
  WITH CHECK ((SELECT is_assistant()) AND status = 'draft' AND owner_id = auth.uid());
CREATE POLICY enemies_assistant_delete ON enemies
  FOR DELETE TO authenticated
  USING ((SELECT is_assistant()) AND status = 'draft' AND owner_id = auth.uid());

-- ============================================================================
-- DRAFTS
-- ============================================================================

CREATE OR REPLACE FUNCTION is_own_draft(p_entity_type TEXT, p_entity_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SET search_path = public, pg_temp
AS $$
BEGIN
  CASE p_entity_type
    WHEN 'person' THEN RETURN EXISTS (SELECT 1 FROM people WHERE id = p_entity_id AND status = 'draft' AND owner_id = auth.uid());
    WHEN 'place'  THEN RETURN EXISTS (SELECT 1 FROM places WHERE id = p_entity_id AND status = 'draft' AND owner_id = auth.uid());
    WHEN 'quest'  THEN RETURN EXISTS (SELECT 1 FROM quests WHERE id = p_entity_id AND status = 'draft' AND owner_id = auth.uid());
    WHEN 'enemy'  THEN RETURN EXISTS (SELECT 1 FROM enemies WHERE id = p_entity_id AND status = 'draft' AND owner_id = auth.uid());
    ELSE RETURN FALSE;
  END CASE;
END;
$$;

CREATE OR REPLACE FUNCTION publish_draft(p_entity_type TEXT, p_entity_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
  v_author UUID;
BEGIN
  IF NOT is_gm() THEN
    RAISE EXCEPTION 'Only a GM can publish drafts' USING ERRCODE = '42501';
  END IF;

  CASE p_entity_type
    WHEN 'person' THEN
      UPDATE people p SET status = 'published', owner_id = auth.uid()
      FROM (SELECT owner_id FROM people WHERE id = p_entity_id) old
      WHERE p.id = p_entity_id AND p.status = 'draft' RETURNING old.owner_id INTO v_author;
    WHEN 'place' THEN
      UPDATE places p SET status = 'published', owner_id = auth.uid()
      FROM (SELECT owner_id FROM places WHERE id = p_entity_id) old
      WHERE p.id = p_entity_id AND p.status = 'draft' RETURNING old.owner_id INTO v_author;
    WHEN 'quest' THEN
      UPDATE quests p SET status = 'published', owner_id = auth.uid()
      FROM (SELECT owner_id FROM quests WHERE id = p_entity_id) old
      WHERE p.id = p_entity_id AND p.status = 'draft' RETURNING old.owner_id INTO v_author;
    WHEN 'enemy' THEN
      UPDATE enemies p SET status = 'published', owner_id = auth.uid()
      FROM (SELECT owner_id FROM enemies WHERE id = p_entity_id) old
      WHERE p.id = p_entity_id AND p.status = 'draft' RETURNING old.owner_id INTO v_author;
    ELSE
      RAISE EXCEPTION 'Unknown entity type %', p_entity_type USING ERRCODE = '22023';
  END CASE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'No draft % %', p_entity_type, p_entity_id USING ERRCODE = 'P0002';
  END IF;

  UPDATE info_boxes SET owner_id = auth.uid()
  WHERE entity_type = p_entity_type AND entity_id = p_entity_id AND owner_id IS NOT DISTINCT FROM v_author;

  IF p_entity_type = 'person' THEN
    INSERT INTO person_relationships (person_id, related_person_id, relationship_type)
    SELECT related_person_id, person_id, inverse_relationship(relationship_type)
    FROM person_relationships
    WHERE person_id = p_entity_id AND inverse_relationship(relationship_type) IS NOT NULL
    ON CONFLICT DO NOTHING;
  END IF;
END;
$$;

-- A draft enemy that is the base of other draft variants cannot be discarded
-- on its own (the foreign key refuses); discard the variants first.
CREATE OR REPLACE FUNCTION discard_draft(p_entity_type TEXT, p_entity_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NOT is_gm() THEN
    RAISE EXCEPTION 'Only a GM can discard drafts' USING ERRCODE = '42501';
  END IF;

  CASE p_entity_type
    WHEN 'person' THEN DELETE FROM people WHERE id = p_entity_id AND status = 'draft';
    WHEN 'place'  THEN DELETE FROM places WHERE id = p_entity_id AND status = 'draft';
    WHEN 'quest'  THEN DELETE FROM quests WHERE id = p_entity_id AND status = 'draft';
    WHEN 'enemy'  THEN DELETE FROM enemies WHERE id = p_entity_id AND status = 'draft';
    ELSE RAISE EXCEPTION 'Unknown entity type %', p_entity_type USING ERRCODE = '22023';
  END CASE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'No draft % %', p_entity_type, p_entity_id USING ERRCODE = 'P0002';
  END IF;

  DELETE FROM info_boxes WHERE entity_type = p_entity_type AND entity_id = p_entity_id;
  DELETE FROM document_access WHERE entity_type = p_entity_type AND entity_id = p_entity_id;
END;
$$;

-- ============================================================================
-- MENTIONS
-- ============================================================================

ALTER TABLE mentions DROP CONSTRAINT mentions_source_type_check;
ALTER TABLE mentions ADD CONSTRAINT mentions_source_type_check
  CHECK (source_type IN ('achievement', 'enemy', 'historic_event', 'info_box', 'note', 'quest', 'rule'));
ALTER TABLE mentions DROP CONSTRAINT mentions_entity_type_check;
ALTER TABLE mentions ADD CONSTRAINT mentions_entity_type_check
  CHECK (entity_type IN ('person', 'place', 'quest', 'note', 'enemy'));

-- Same as 012, with `enemy` in the pattern.
CREATE OR REPLACE FUNCTION rebuild_mentions()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_source_type TEXT := TG_ARGV[0];
  v_new JSONB;
  v_old JSONB;
  v_path TEXT[];
  v_changed BOOLEAN := FALSE;
  i INTEGER;
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM mentions WHERE source_type = v_source_type AND source_id = OLD.id;
    RETURN NULL;
  END IF;

  v_new := to_jsonb(NEW);

  IF TG_OP = 'UPDATE' THEN
    v_old := to_jsonb(OLD);
    FOR i IN 1 .. TG_NARGS - 1 LOOP
      v_path := string_to_array(TG_ARGV[i], '.');
      IF (v_new #>> v_path) IS DISTINCT FROM (v_old #>> v_path) THEN
        v_changed := TRUE;
      END IF;
    END LOOP;
    IF NOT v_changed AND NEW.id = OLD.id THEN
      RETURN NULL;
    END IF;
    DELETE FROM mentions WHERE source_type = v_source_type AND source_id = OLD.id;
  END IF;

  FOR i IN 1 .. TG_NARGS - 1 LOOP
    INSERT INTO mentions (source_type, source_id, field, entity_type, entity_id)
    SELECT DISTINCT v_source_type, NEW.id, TG_ARGV[i], m[1], m[2]::UUID
    FROM regexp_matches(
      COALESCE(v_new #>> string_to_array(TG_ARGV[i], '.'), ''),
      '\]\(mention:(person|place|quest|note|enemy)/([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})\)',
      'g'
    ) AS m
    ON CONFLICT ON CONSTRAINT mentions_unique DO NOTHING;
  END LOOP;

  RETURN NULL;
END;
$$;

-- The Markdown fields of a stat block are whatever the schema says, so the
-- whole stats object is scanned as one field: a link survives JSON encoding.
CREATE TRIGGER enemies_mentions
  AFTER INSERT OR UPDATE OR DELETE ON enemies
  FOR EACH ROW EXECUTE FUNCTION rebuild_mentions('enemy', 'stats');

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
    WHEN 'info_box'       THEN RETURN EXISTS (SELECT 1 FROM info_boxes WHERE id = p_source_id);
    WHEN 'note'           THEN RETURN EXISTS (SELECT 1 FROM notes WHERE id = p_source_id);
    WHEN 'quest'          THEN RETURN EXISTS (SELECT 1 FROM quests WHERE id = p_source_id);
    WHEN 'rule'           THEN RETURN EXISTS (SELECT 1 FROM rules WHERE id = p_source_id);
    ELSE RETURN FALSE;
  END CASE;
END;
$$;

CREATE OR REPLACE FUNCTION mention_targets_exist(p_refs JSONB)
RETURNS TABLE (entity_type TEXT, entity_id UUID)
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT r.entity_type, r.entity_id
  FROM (
    SELECT * FROM jsonb_to_recordset(p_refs) AS x(entity_type TEXT, entity_id UUID)
    LIMIT 500
  ) AS r
  WHERE CASE r.entity_type
    WHEN 'person' THEN EXISTS (SELECT 1 FROM people WHERE id = r.entity_id)
    WHEN 'place'  THEN EXISTS (SELECT 1 FROM places WHERE id = r.entity_id)
    WHEN 'quest'  THEN EXISTS (SELECT 1 FROM quests WHERE id = r.entity_id)
    WHEN 'note'   THEN EXISTS (SELECT 1 FROM notes WHERE id = r.entity_id)
    WHEN 'enemy'  THEN EXISTS (SELECT 1 FROM enemies WHERE id = r.entity_id)
    ELSE FALSE
  END;
$$;

-- ============================================================================
-- CLAUDE: MEANINGS AND VALUES IN USE
-- ============================================================================

COMMENT ON TABLE enemies IS 'GM-only enemy library: stat blocks to prepare fights with, not people of the world. stats follows rules_config.enemy_schema of this game system. A variant (parent_id set) stores only its overrides of the base: scalars replace, null removes, repeatable groups such as attacks merge by item id (an item with "_remove": true drops it), lists are replaced whole. Use get_entity for the resolved stat block.';
COMMENT ON COLUMN enemies.category IS 'Free-text grouping, e.g. Fußvolk, Spezialgegner.';
COMMENT ON COLUMN enemies.parent_id IS 'The base enemy of a variant; null for a base. Variants have no variants.';
COMMENT ON COLUMN enemies.stats IS 'The stat block (a variant: only its overrides), keyed by the fields of rules_config.enemy_schema.';
COMMENT ON COLUMN enemies.status IS 'draft (only GMs and Claude see it, waiting for review) or published.';
COMMENT ON COLUMN people.combat_stats IS 'Combat values that have no attribute or feat row (attacks, GS, special rules, ...), in the shape of rules_config.enemy_schema. Set when a person is created from an enemy; a copy, not linked to it.';

-- Same as 016, plus enemies.category.
CREATE OR REPLACE FUNCTION public.assistant_column_values(p_table TEXT) RETURNS JSONB
LANGUAGE sql STABLE SECURITY INVOKER
SET search_path = public, pg_catalog
AS $$
  WITH counted(col, value, n) AS (
              SELECT 'tag', tag, count(*) FROM person_tags WHERE p_table = 'person_tags' GROUP BY tag
    UNION ALL SELECT 'category', category, count(*) FROM notes WHERE p_table = 'notes' GROUP BY category
    UNION ALL SELECT 'race', race, count(*) FROM people WHERE p_table = 'people' GROUP BY race
    UNION ALL SELECT 'culture', culture, count(*) FROM people WHERE p_table = 'people' GROUP BY culture
    UNION ALL SELECT 'profession', profession, count(*) FROM people WHERE p_table = 'people' GROUP BY profession
    UNION ALL SELECT 'character', character, count(*) FROM inventory WHERE p_table = 'inventory' GROUP BY character
    UNION ALL SELECT 'category', category, count(*) FROM enemies WHERE p_table = 'enemies' GROUP BY category
  ),
  ranked AS (
    SELECT *, row_number() OVER (PARTITION BY col ORDER BY n DESC, value) AS rank
    FROM counted WHERE value IS NOT NULL AND value <> ''
  ),
  per_column(col, vals) AS (
    SELECT col, jsonb_agg(jsonb_build_object('value', value, 'count', n) ORDER BY rank)
    FROM ranked WHERE rank <= 200
    GROUP BY col
  )
  SELECT COALESCE(jsonb_object_agg(col, vals), '{}'::JSONB) FROM per_column;
$$;

-- ============================================================================
-- STORAGE: enemies/<enemy id>/… is GM-only
-- ============================================================================

-- Reading needs no policy: the bucket is public, and the file names carry a
-- nanoid. Inside the subquery the object path must be written objects.name
-- (see 006). The assistant uploads nothing (013's restrictive policies).
CREATE POLICY "GMs can upload enemy files"
ON storage.objects FOR INSERT
TO authenticated
WITH CHECK (
  bucket_id = 'the-eighth'
  AND split_part(name, '/', 1) = 'enemies'
  AND is_gm()
  AND EXISTS (SELECT 1 FROM enemies WHERE id::text = split_part(objects.name, '/', 2))
);

CREATE POLICY "GMs can update enemy files"
ON storage.objects FOR UPDATE
TO authenticated
USING (
  bucket_id = 'the-eighth'
  AND split_part(name, '/', 1) = 'enemies'
  AND is_gm()
);

CREATE POLICY "GMs can delete enemy files"
ON storage.objects FOR DELETE
TO authenticated
USING (
  bucket_id = 'the-eighth'
  AND split_part(name, '/', 1) = 'enemies'
  AND is_gm()
);

-- ============================================================================
-- REALTIME
-- ============================================================================

ALTER PUBLICATION supabase_realtime ADD TABLE enemies;
