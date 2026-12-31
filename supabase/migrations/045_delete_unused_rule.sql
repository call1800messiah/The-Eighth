-- ============================================================================
-- 045: Deleting a rule nobody has (#121)
-- ============================================================================
-- Rules are shared by everyone at the table, and person_* rows go with their
-- rule (ON DELETE CASCADE), so deleting one in use would silently take it from
-- every character. Stat blocks (library enemies, combatants, an NPC's combat
-- values) link rules by id inside their JSON and would keep a dead link.
-- rule_usage() says whether anyone has a rule, delete_rule() deletes it only
-- when nobody does. Both look past RLS, because the caller may not see everyone
-- who has it; only GMs learn how many there are.
--
-- Every member may delete an unused rule, as they may add and edit any (033).
-- The delete policy on the table itself stays GM-only.
--
-- Additive. On an existing database apply it alone:
--   psql -1 -v ON_ERROR_STOP=1 -f 045_delete_unused_rule.sql
-- ============================================================================

-- Internal: how many people, library enemies and combatants have the rule,
-- whatever kind of rule it is. A stat block holds the id only as a link.
CREATE FUNCTION rule_holders(p_rule_id UUID, OUT people INTEGER, OUT enemies INTEGER, OUT combatants INTEGER)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT (SELECT count(DISTINCT person_id)::INTEGER FROM (
    SELECT person_id FROM person_advantages    WHERE rule_id = p_rule_id UNION ALL
    SELECT person_id FROM person_disadvantages WHERE rule_id = p_rule_id UNION ALL
    SELECT person_id FROM person_feats         WHERE rule_id = p_rule_id UNION ALL
    SELECT person_id FROM person_skills        WHERE rule_id = p_rule_id UNION ALL
    SELECT person_id FROM person_spells        WHERE rule_id = p_rule_id UNION ALL
    SELECT person_id FROM person_cantrips      WHERE rule_id = p_rule_id UNION ALL
    SELECT person_id FROM person_liturgies     WHERE rule_id = p_rule_id UNION ALL
    SELECT p.id FROM people p WHERE strpos(p.combat_stats::TEXT, p_rule_id::TEXT) > 0
  ) holders),
  (SELECT count(*)::INTEGER FROM enemies e WHERE strpos(e.stats::TEXT, p_rule_id::TEXT) > 0),
  (SELECT count(*)::INTEGER FROM combatants c WHERE strpos(c.stats::TEXT, p_rule_id::TEXT) > 0)
$$;

REVOKE ALL ON FUNCTION rule_holders(UUID) FROM PUBLIC, anon, authenticated;

-- {"used": true, "people": 3, "enemies": 1, "combatants": 0}; the numbers are
-- null for everyone but GMs.
CREATE FUNCTION rule_usage(p_rule_id UUID) RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v RECORD;
  v_gm BOOLEAN := is_gm();
BEGIN
  SELECT * INTO v FROM rule_holders(p_rule_id);
  RETURN jsonb_build_object(
    'used', v.people + v.enemies + v.combatants > 0,
    'people', CASE WHEN v_gm THEN v.people END,
    'enemies', CASE WHEN v_gm THEN v.enemies END,
    'combatants', CASE WHEN v_gm THEN v.combatants END
  );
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
  IF (rule_usage(p_rule_id) ->> 'used')::BOOLEAN THEN
    RETURN false;
  END IF;
  DELETE FROM rules WHERE id = p_rule_id;
  RETURN true;
END;
$$;

REVOKE ALL ON FUNCTION delete_rule(UUID) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION delete_rule(UUID) TO authenticated;
