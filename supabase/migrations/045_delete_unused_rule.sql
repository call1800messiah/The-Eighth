-- ============================================================================
-- 045: Deleting a rule nobody has (#121)
-- ============================================================================
-- Rules are shared by everyone at the table, and person_* rows go with their
-- rule (ON DELETE CASCADE), so deleting one in use would silently take it from
-- every character. rule_usage() says whether anyone has a rule, delete_rule()
-- deletes it only when nobody does. Both look past RLS, because the caller may
-- not see everyone who has it; only GMs learn how many there are.
--
-- Every member may delete an unused rule, as they may add and edit any (033).
-- The delete policy on the table itself stays GM-only.
--
-- Additive. On an existing database apply it alone:
--   psql -1 -v ON_ERROR_STOP=1 -f 045_delete_unused_rule.sql
-- ============================================================================

-- Internal: everyone who has the rule, whatever kind of rule it is.
CREATE FUNCTION rule_holder_count(p_rule_id UUID) RETURNS INTEGER
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT count(DISTINCT person_id)::INTEGER FROM (
    SELECT person_id FROM person_advantages    WHERE rule_id = p_rule_id UNION ALL
    SELECT person_id FROM person_disadvantages WHERE rule_id = p_rule_id UNION ALL
    SELECT person_id FROM person_feats         WHERE rule_id = p_rule_id UNION ALL
    SELECT person_id FROM person_skills        WHERE rule_id = p_rule_id UNION ALL
    SELECT person_id FROM person_spells        WHERE rule_id = p_rule_id UNION ALL
    SELECT person_id FROM person_cantrips      WHERE rule_id = p_rule_id UNION ALL
    SELECT person_id FROM person_liturgies     WHERE rule_id = p_rule_id
  ) holders
$$;

REVOKE ALL ON FUNCTION rule_holder_count(UUID) FROM PUBLIC, anon, authenticated;

-- {"used": true, "count": 3}; count is null for everyone but GMs.
CREATE FUNCTION rule_usage(p_rule_id UUID) RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_count INTEGER := rule_holder_count(p_rule_id);
BEGIN
  RETURN jsonb_build_object('used', v_count > 0, 'count', CASE WHEN is_gm() THEN v_count END);
END;
$$;

REVOKE ALL ON FUNCTION rule_usage(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION rule_usage(UUID) TO authenticated;

-- True when the rule is gone, false when someone has it and it stays.
CREATE FUNCTION delete_rule(p_rule_id UUID) RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF auth.uid() IS NULL OR is_assistant() THEN
    RAISE EXCEPTION 'may not delete rules' USING ERRCODE = '42501';
  END IF;
  -- Whoever is giving the rule to a character right now either finishes first
  -- and is counted below, or waits and finds the rule gone.
  PERFORM 1 FROM rules WHERE id = p_rule_id FOR UPDATE;
  IF rule_holder_count(p_rule_id) > 0 THEN
    RETURN false;
  END IF;
  DELETE FROM rules WHERE id = p_rule_id;
  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION delete_rule(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION delete_rule(UUID) TO authenticated;
