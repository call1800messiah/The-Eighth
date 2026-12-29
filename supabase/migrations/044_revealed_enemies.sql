-- Players browse the enemy types they have met (#117). Additive.
--
-- A GM shares a base type through document_access (entity_type 'enemy'), as
-- for people and places. The enemies table stays closed to players: its
-- policies are unchanged, so stats and variants cannot be read. Players read
-- this view instead, which returns name, category and cover image only.
--
-- The view runs with its owner's rights on purpose (no security_invoker), so
-- its WHERE clause is the access rule: published bases shared with the
-- caller. The cover image keeps its own access (034): one that is not shared
-- with the caller is left out. GMs and the assistant read enemies itself.

CREATE VIEW revealed_enemies
WITH (security_barrier = true)
AS
  SELECT e.id, e.name, e.category, i.storage_path AS image_path
  FROM enemies e
  LEFT JOIN image_links l
    ON l.entity_type = 'enemy' AND l.entity_id = e.id AND l.role = 'cover'
  LEFT JOIN images i
    ON i.id = l.image_id
    AND (
      i.owner_id = auth.uid()
      OR EXISTS (
        SELECT 1 FROM document_access a
        WHERE a.entity_type = 'image' AND a.entity_id = i.id AND a.user_id = auth.uid()
      )
    )
  WHERE e.parent_id IS NULL
    AND e.status = 'published'
    AND EXISTS (
      SELECT 1 FROM document_access a
      WHERE a.entity_type = 'enemy' AND a.entity_id = e.id AND a.user_id = auth.uid()
    );

REVOKE ALL ON revealed_enemies FROM PUBLIC, anon, authenticated;
GRANT SELECT ON revealed_enemies TO authenticated;

COMMENT ON VIEW revealed_enemies IS
  'Enemy types shared with the caller: name, category and cover image, never stats or variants.';


-- Deleting an enemy ends its sharing.
CREATE FUNCTION remove_enemy_access() RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  DELETE FROM document_access WHERE entity_type = 'enemy' AND entity_id = OLD.id;
  RETURN NULL;
END;
$$;

REVOKE ALL ON FUNCTION remove_enemy_access() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER enemies_remove_access
  AFTER DELETE ON enemies
  FOR EACH ROW EXECUTE FUNCTION remove_enemy_access();
