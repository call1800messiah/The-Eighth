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
-- p_shared: TRUE only images shared with someone (a document_access row),
-- FALSE only those shared with no one; NULL both. Meant for GMs, who see
-- every row; for a player it reads their own rows only.
-- p_sort: 'uploaded' (newest first) or 'in_game' (latest in-game date first,
-- undated last). Ties break by upload time and id, so paging is stable.

CREATE FUNCTION search_images(
  p_kinds    image_kind[] DEFAULT NULL,
  p_tags     JSONB DEFAULT '[]',
  p_untagged BOOLEAN DEFAULT FALSE,
  p_shared   BOOLEAN DEFAULT NULL,
  p_sort     TEXT DEFAULT 'uploaded',
  p_limit    INTEGER DEFAULT 60,
  p_offset   INTEGER DEFAULT 0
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
  )
  SELECT i.id, i.storage_path, i.width, i.height, i.kind, i.caption, i.alt_text, i.credit,
         i.in_game_day, i.in_game_precision, i.owner_id, i.created_at,
         EXISTS (SELECT 1 FROM document_access d WHERE d.entity_type = 'image' AND d.entity_id = i.id),
         (SELECT COALESCE(jsonb_agg(jsonb_build_object(
                    'entity_type', l.entity_type, 'entity_id', l.entity_id, 'role', l.role)
                  ORDER BY l.created_at, l.id), '[]'::JSONB)
          FROM image_links l WHERE l.image_id = i.id)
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
  AND (p_shared IS NULL OR p_shared = EXISTS (
    SELECT 1 FROM document_access d WHERE d.entity_type = 'image' AND d.entity_id = i.id))
  ORDER BY CASE WHEN p_sort = 'in_game' THEN i.in_game_day END DESC NULLS LAST,
           i.created_at DESC, i.id
  LIMIT LEAST(GREATEST(COALESCE(p_limit, 60), 1), 200)
  OFFSET GREATEST(COALESCE(p_offset, 0), 0);
$$;

COMMENT ON FUNCTION search_images(image_kind[], JSONB, BOOLEAN, BOOLEAN, TEXT, INTEGER, INTEGER) IS
  'Images the caller may see, filtered by kind, tags (AND, optionally with sub-places and sub-quests), untagged and shared, paged; with the links the caller may see.';

REVOKE ALL ON FUNCTION search_images(image_kind[], JSONB, BOOLEAN, BOOLEAN, TEXT, INTEGER, INTEGER) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION search_images(image_kind[], JSONB, BOOLEAN, BOOLEAN, TEXT, INTEGER, INTEGER) TO authenticated;
