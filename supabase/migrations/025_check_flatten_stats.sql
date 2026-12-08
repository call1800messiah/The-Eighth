-- Replace the old signature so older clients cannot bypass the snapshot check.
BEGIN;

DROP FUNCTION delete_enemy(UUID, JSONB, BOOLEAN);

CREATE FUNCTION delete_enemy(
  p_id UUID,
  p_variants JSONB DEFAULT '[]',   -- id; flatten also supplies resolved stats and stored own_stats
  p_flatten BOOLEAN DEFAULT FALSE,
  p_base_stats JSONB DEFAULT NULL  -- base snapshot used to resolve the variants
)
RETURNS VOID
LANGUAGE plpgsql
-- SECURITY INVOKER: RLS decides who may delete or change which enemy.
SET search_path = public, pg_temp
AS $$
DECLARE
  v_base_stats JSONB;
  v_named UUID[];
  v_actual UUID[];
BEGIN
  SELECT stats INTO v_base_stats FROM enemies WHERE id = p_id FOR UPDATE;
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
    -- All participating rows are locked. Compare the exact inputs to mergeStats,
    -- including fields that the current schema does not recognize.
    IF cardinality(v_actual) > 0 AND (v_base_stats IS DISTINCT FROM p_base_stats OR EXISTS (
      SELECT 1
      FROM jsonb_to_recordset(p_variants) AS v(id UUID, own_stats JSONB)
      JOIN enemies e ON e.id = v.id
      WHERE e.stats IS DISTINCT FROM v.own_stats
    )) THEN
      RAISE EXCEPTION 'The stats of enemy % or its variants changed', p_id
        USING ERRCODE = '40001', HINT = 'Reload the enemy and decide again.';
    END IF;

    UPDATE enemies e SET parent_id = NULL, stats = v.stats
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

REVOKE ALL ON FUNCTION delete_enemy(UUID, JSONB, BOOLEAN, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION delete_enemy(UUID, JSONB, BOOLEAN, JSONB) TO authenticated;

COMMIT;
