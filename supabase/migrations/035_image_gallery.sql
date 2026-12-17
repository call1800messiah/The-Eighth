-- 035: the image gallery (#100).
--
-- search_images() filters and pages the images the caller may see, with the
-- links (tags and display roles) the caller may see on each. SECURITY
-- INVOKER: the images and image_links policies decide every row, so a
-- player never finds a hidden image, nor an image through a tag to an entity
-- hidden from them (that link is invisible, so it matches nothing), and the
-- links returned leave such tags out. The gallery shows no counts, so a
-- filter cannot leak what it hides either.
--
-- p_tags: a JSON array of {"type": image_entity_type, "id": uuid,
-- "children": boolean}. An image must carry every tag (AND), in any role.
-- With children, a place or quest tag also matches its descendants through
-- parent_id (those the caller sees).
-- p_untagged: only images without any link the caller sees.
-- p_shared: TRUE only images players see, FALSE only those no player sees;
-- NULL both. An image is seen through a document_access row or as a fight's
-- map (images_combat_map_read lets every signed-in user read those). Meant
-- for GMs, who see every row; for a player it reads their own rows only.
-- p_sort: 'uploaded' (newest first) or 'in_game' (latest in-game date first,
-- undated last). Ties break by upload time and id, so paging is stable.
-- p_display_first: the first tag's display images (portrait, banner, cover,
-- icon) come before everything else, so an entity's image strip always shows
-- them however old they are.

CREATE FUNCTION search_images(
  p_kinds         image_kind[] DEFAULT NULL,
  p_tags          JSONB DEFAULT '[]',
  p_untagged      BOOLEAN DEFAULT FALSE,
  p_shared        BOOLEAN DEFAULT NULL,
  p_sort          TEXT DEFAULT 'uploaded',
  p_limit         INTEGER DEFAULT 60,
  p_offset        INTEGER DEFAULT 0,
  p_display_first BOOLEAN DEFAULT FALSE
)
RETURNS TABLE (
  id                UUID,
  storage_path      TEXT,
  width             INTEGER,
  height            INTEGER,
  kind              image_kind,
  caption           TEXT,
  alt_text          TEXT,
  credit            TEXT,
  in_game_day       BIGINT,
  in_game_precision TEXT,
  owner_id          UUID,
  created_at        TIMESTAMPTZ,
  shared            BOOLEAN,
  links             JSONB
)
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
  WITH RECURSIVE tags AS (
    SELECT x.n,
           (x.t->>'type')::image_entity_type AS type,
           (x.t->>'id')::UUID AS id,
           COALESCE((x.t->>'children')::BOOLEAN, FALSE) AS children
    FROM jsonb_array_elements(COALESCE(p_tags, '[]'::JSONB)) WITH ORDINALITY AS x(t, n)
  ),
  -- Each tag with the entities it matches: itself, and with children every
  -- place or quest below it. UNION stops on a cycle.
  expanded (n, type, id) AS (
    SELECT n, type, id FROM tags
    UNION
    SELECT e.n, e.type, c.id
    FROM expanded e
    JOIN tags t ON t.n = e.n AND t.children
    JOIN LATERAL (
      SELECT pl.id FROM places pl WHERE e.type = 'place' AND pl.parent_id = e.id
      UNION ALL
      SELECT q.id FROM quests q WHERE e.type = 'quest' AND q.parent_id = e.id
    ) c ON TRUE
  ),
  found AS (
    SELECT i.*,
           EXISTS (SELECT 1 FROM document_access d WHERE d.entity_type = 'image' AND d.entity_id = i.id)
             OR EXISTS (SELECT 1 FROM combat_maps m WHERE m.image_id = i.id) AS is_shared,
           p_display_first AND EXISTS (
             SELECT 1 FROM image_links l JOIN tags t ON t.n = 1
             WHERE l.image_id = i.id AND l.entity_type = t.type AND l.entity_id = t.id
             AND l.role IN ('portrait', 'banner', 'cover', 'icon')
           ) AS is_display
    FROM images i
    WHERE (p_kinds IS NULL OR cardinality(p_kinds) = 0 OR i.kind = ANY (p_kinds))
    AND NOT EXISTS (
      SELECT 1 FROM tags t
      WHERE NOT EXISTS (
        SELECT 1 FROM image_links l
        JOIN expanded e ON e.n = t.n AND e.type = l.entity_type AND e.id = l.entity_id
        WHERE l.image_id = i.id
      )
    )
    AND (NOT COALESCE(p_untagged, FALSE) OR NOT EXISTS (SELECT 1 FROM image_links l WHERE l.image_id = i.id))
  )
  SELECT f.id, f.storage_path, f.width, f.height, f.kind, f.caption, f.alt_text, f.credit,
         f.in_game_day, f.in_game_precision, f.owner_id, f.created_at, f.is_shared,
         (SELECT COALESCE(jsonb_agg(jsonb_build_object(
                    'entity_type', l.entity_type, 'entity_id', l.entity_id, 'role', l.role)
                  ORDER BY l.created_at, l.id), '[]'::JSONB)
          FROM image_links l WHERE l.image_id = f.id)
  FROM found f
  WHERE p_shared IS NULL OR p_shared = f.is_shared
  ORDER BY f.is_display DESC,
           CASE WHEN p_sort = 'in_game' THEN f.in_game_day END DESC NULLS LAST,
           f.created_at DESC, f.id
  LIMIT LEAST(GREATEST(COALESCE(p_limit, 60), 1), 200)
  OFFSET GREATEST(COALESCE(p_offset, 0), 0);
$$;

COMMENT ON FUNCTION search_images(image_kind[], JSONB, BOOLEAN, BOOLEAN, TEXT, INTEGER, INTEGER, BOOLEAN) IS
  'Images the caller may see, filtered by kind, tags (AND, optionally with sub-places and sub-quests), untagged and shared, paged; with the links the caller may see.';

REVOKE ALL ON FUNCTION search_images(image_kind[], JSONB, BOOLEAN, BOOLEAN, TEXT, INTEGER, INTEGER, BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION search_images(image_kind[], JSONB, BOOLEAN, BOOLEAN, TEXT, INTEGER, INTEGER, BOOLEAN) TO authenticated;
