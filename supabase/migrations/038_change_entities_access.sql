-- ============================================================================
-- 038: change_entities_access() — access on several items at once
-- ============================================================================
-- The gallery's "Zugriff regeln" for a selection of images: grant to some
-- users and revoke from others on every selected item, all or nothing.
--
-- Each item's new list is its current rows plus p_grant minus p_revoke
-- (a user in both lists ends revoked), applied through set_entity_access(),
-- so display images follow and the access rules stay in one place.
-- SECURITY INVOKER: the document_access policies decide, item by item; one
-- item the caller may not share (not GM or owner) raises and rolls back
-- the whole call, also for a revoke only. Returns the entity
-- types whose rows changed, to broadcast.
--
-- Additive. On an existing database apply it alone:
--   psql -1 -v ON_ERROR_STOP=1 -f 038_change_entities_access.sql
-- ============================================================================

CREATE FUNCTION change_entities_access(
  p_entity_type TEXT,
  p_entity_ids UUID[],
  p_grant UUID[],
  p_revoke UUID[]
)
RETURNS TEXT[]
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_id      UUID;
  v_users   UUID[];
  v_changed TEXT[] := '{}';
BEGIN
  FOR v_id IN SELECT DISTINCT unnest(COALESCE(p_entity_ids, '{}')) LOOP
    -- The same check as the document_access write policies, up front: RLS
    -- alone would let a revoke on an item the caller may not share pass as a
    -- silent no-op (its rows are hidden from the delete) while the other
    -- items change, and the call must be all or nothing.
    IF NOT (is_gm() OR is_entity_owner(p_entity_type, v_id)) THEN
      RAISE EXCEPTION 'not allowed to change the access of % %', p_entity_type, v_id
        USING ERRCODE = '42501';
    END IF;

    SELECT COALESCE(array_agg(u), '{}') INTO v_users
    FROM (
      SELECT user_id AS u FROM document_access
      WHERE entity_type = p_entity_type AND entity_id = v_id
      UNION
      SELECT unnest(COALESCE(p_grant, '{}'))
      EXCEPT
      SELECT unnest(COALESCE(p_revoke, '{}'))
    ) AS next_users;

    v_changed := v_changed || set_entity_access(p_entity_type, v_id, v_users);
  END LOOP;

  RETURN ARRAY(SELECT DISTINCT t FROM unnest(v_changed) AS t ORDER BY t);
END;
$$;

COMMENT ON FUNCTION change_entities_access(TEXT, UUID[], UUID[], UUID[]) IS
  'Grants p_grant and revokes p_revoke on every item of p_entity_ids in one transaction (revoke wins), through set_entity_access(). Returns the changed entity types.';

REVOKE ALL ON FUNCTION change_entities_access(TEXT, UUID[], UUID[], UUID[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION change_entities_access(TEXT, UUID[], UUID[], UUID[]) TO authenticated;
