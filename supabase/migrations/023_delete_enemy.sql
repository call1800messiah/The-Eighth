-- Deleting an enemy with its variants in one transaction (#82).
--
-- The caller names the variants it decided about, with their resolved stat
-- blocks when they are to be flattened (the merge is TypeScript code in
-- libs/stat-blocks). If the base has a variant the caller did not name, for
-- example one Claude drafted while the dialog was open, nothing is changed:
-- the caller reloads and asks again.

CREATE FUNCTION delete_enemy(
  p_id UUID,
  p_variants JSONB DEFAULT '[]',   -- [{"id": "…", "stats": {…}}, ...]
  p_flatten BOOLEAN DEFAULT FALSE  -- true: keep them as standalone enemies
)
RETURNS VOID
LANGUAGE plpgsql
-- SECURITY INVOKER: RLS decides who may delete or change which enemy.
SET search_path = public, pg_temp
AS $$
DECLARE
  v_named UUID[];
  v_actual UUID[];
BEGIN
  PERFORM 1 FROM enemies WHERE id = p_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'No enemy %', p_id USING ERRCODE = 'P0002';
  END IF;

  SELECT COALESCE(array_agg(v.id ORDER BY v.id), '{}')
  INTO v_named
  FROM jsonb_to_recordset(COALESCE(p_variants, '[]')) AS v(id UUID);

  SELECT COALESCE(array_agg(id ORDER BY id), '{}')
  INTO v_actual
  FROM (SELECT id FROM enemies WHERE parent_id = p_id FOR UPDATE) AS locked;

  IF v_named IS DISTINCT FROM v_actual THEN
    RAISE EXCEPTION 'The variants of enemy % changed', p_id
      USING ERRCODE = '40001', HINT = 'Reload the enemy and decide again.';
  END IF;

  IF p_flatten THEN
    UPDATE enemies e SET parent_id = NULL, stats = COALESCE(v.stats, '{}')
    FROM jsonb_to_recordset(COALESCE(p_variants, '[]')) AS v(id UUID, stats JSONB)
    WHERE e.id = v.id;
  ELSE
    DELETE FROM enemies WHERE parent_id = p_id;
  END IF;

  DELETE FROM enemies WHERE id = p_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Enemy % was not deleted', p_id USING ERRCODE = '42501';
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION delete_enemy(UUID, JSONB, BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION delete_enemy(UUID, JSONB, BOOLEAN) TO authenticated;
