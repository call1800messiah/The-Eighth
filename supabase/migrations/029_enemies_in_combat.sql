-- Enemies in combat (#83): a combatant can come from the enemy library.
--
-- * combatants.enemy_id remembers the enemy it was added from; the combatant
--   is a copy, so deleting the enemy only clears the link.
-- * combatants.stats is the resolved stat block at the time of adding, so the
--   fight does not change when the library entry does.
-- * rules_config.health_thresholds are the percentages at which players see
--   an enemy's condition change (see HEALTH_LABELS in combat/health.ts).
-- * add_enemy_combatants() adds N numbered instances of an enemy in one
--   transaction: combatants, their attributes and, with positions, tokens.

ALTER TABLE combatants
  ADD COLUMN enemy_id UUID REFERENCES enemies(id) ON DELETE SET NULL,
  ADD COLUMN stats JSONB CHECK (jsonb_typeof(stats) = 'object');

ALTER TABLE rules_config
  ADD COLUMN health_thresholds JSONB NOT NULL DEFAULT '[75, 50, 25]'
    CONSTRAINT rules_config_health_thresholds_check CHECK (
      CASE
        WHEN jsonb_typeof(health_thresholds) = 'array' AND jsonb_array_length(health_thresholds) = 3
          AND jsonb_typeof(health_thresholds -> 0) = 'number'
          AND jsonb_typeof(health_thresholds -> 1) = 'number'
          AND jsonb_typeof(health_thresholds -> 2) = 'number'
        THEN (health_thresholds ->> 0)::NUMERIC < 100
          AND (health_thresholds ->> 0)::NUMERIC > (health_thresholds ->> 1)::NUMERIC
          AND (health_thresholds ->> 1)::NUMERIC > (health_thresholds ->> 2)::NUMERIC
          AND (health_thresholds ->> 2)::NUMERIC > 0
        ELSE FALSE
      END
    );

COMMENT ON COLUMN combatants.enemy_id IS 'The enemy library entry this combatant was added from; null for people and for hand-made enemies, and after the enemy was deleted.';
COMMENT ON COLUMN combatants.stats IS 'Copy of the enemy''s resolved stat block (rules_config.enemy_schema) taken when it was added to the fight. The GM can edit the copy of one combatant afterwards, so it may differ from the enemy and from its siblings.';
COMMENT ON COLUMN rules_config.health_thresholds IS 'Exactly three strictly descending percentages (0 < x < 100) of maximum life at which an enemy''s condition shown to players changes.';

CREATE FUNCTION add_enemy_combatants(
  p_session_id UUID,
  p_enemy_id UUID,
  p_name TEXT,
  p_stats JSONB,
  p_attributes JSONB,           -- [{"type": "lep", "current": 30, "max": 30}, ...], for every instance
  p_initiatives INT[],          -- one entry per instance
  p_positions JSONB DEFAULT NULL  -- [{"x": 100, "y": 200}, ...], one per instance
)
RETURNS SETOF UUID
LANGUAGE plpgsql
-- SECURITY INVOKER: RLS still applies, is_gm() is the explicit gate.
SET search_path = public, pg_temp
AS $$
DECLARE
  v_count INTEGER := COALESCE(cardinality(p_initiatives), 0);
  v_next INTEGER;
  v_id UUID;
  i INTEGER;
BEGIN
  IF NOT is_gm() THEN
    RAISE EXCEPTION 'Only a GM can add enemies to a fight' USING ERRCODE = '42501';
  END IF;
  IF v_count < 1 OR v_count > 50 THEN
    RAISE EXCEPTION 'Add between 1 and 50 enemies at a time' USING ERRCODE = '22023';
  END IF;
  IF btrim(COALESCE(p_name, '')) = '' THEN
    RAISE EXCEPTION 'An enemy needs a name' USING ERRCODE = '22023';
  END IF;
  IF p_positions IS NOT NULL AND (jsonb_typeof(p_positions) <> 'array' OR jsonb_array_length(p_positions) <> v_count) THEN
    RAISE EXCEPTION 'Give one position per enemy' USING ERRCODE = '22023';
  END IF;

  -- Serialize concurrent adds to the same fight so numbers stay unique.
  PERFORM 1 FROM combat_sessions WHERE id = p_session_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Combat session not found' USING ERRCODE = '22023';
  END IF;

  -- Prefix comparison instead of a regex built from the name, so characters
  -- such as parentheses in names are harmless.
  SELECT COALESCE(MAX(substring(name FROM length(p_name) + 2)::INT), 0) + 1
  INTO v_next
  FROM combatants
  WHERE combat_session_id = p_session_id
    AND left(name, length(p_name) + 1) = p_name || ' '
    AND substring(name FROM length(p_name) + 2) ~ '^\d{1,9}$';

  FOR i IN 1..v_count LOOP
    INSERT INTO combatants (combat_session_id, name, initiative, enemy_id, stats)
    VALUES (p_session_id, p_name || ' ' || (v_next + i - 1), p_initiatives[i], p_enemy_id, p_stats)
    RETURNING id INTO v_id;

    INSERT INTO combatant_attributes (combatant_id, type, current, max)
    SELECT v_id, a.type, a.current, a.max
    FROM jsonb_to_recordset(COALESCE(p_attributes, '[]')) AS a(type TEXT, current INTEGER, max INTEGER);

    IF p_positions IS NOT NULL THEN
      INSERT INTO combat_tokens (combatant_id, x, y)
      SELECT v_id, (p_positions->(i - 1)->>'x')::REAL, (p_positions->(i - 1)->>'y')::REAL;
    END IF;

    RETURN NEXT v_id;
  END LOOP;
END;
$$;

COMMENT ON FUNCTION add_enemy_combatants(UUID, UUID, TEXT, JSONB, JSONB, INT[], JSONB) IS
  'GM only. Adds one numbered combatant ("<name> 1", "<name> 2", continuing after the highest number in the fight) per entry of p_initiatives, each with the given attributes and, if p_positions is given, a map token. Returns the new ids in order.';
