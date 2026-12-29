-- Turn and round tracking in combat (#114). Additive.
--
-- * combat_sessions: the round, whose turn it is, and the turns before it, so
--   a step can be undone exactly.
-- * combatants.has_acted: done in this round.
-- * next_turn(), previous_turn(), restart_turns(): GM only, one transaction
--   each.
--
-- Order: initiative descending, then id, among combatants that are active.
-- combat.service.ts sorts the same way.

ALTER TABLE combat_sessions
  ADD COLUMN round INTEGER NOT NULL DEFAULT 1 CHECK (round >= 1),
  ADD COLUMN active_combatant_id UUID REFERENCES combatants(id) ON DELETE SET NULL,
  ADD COLUMN turn_history JSONB NOT NULL DEFAULT '[]'
    CHECK (jsonb_typeof(turn_history) = 'array');

ALTER TABLE combatants
  ADD COLUMN has_acted BOOLEAN NOT NULL DEFAULT false;

COMMENT ON COLUMN combat_sessions.round IS 'The combat round (Kampfrunde, KR) the fight is in, from 1.';
COMMENT ON COLUMN combat_sessions.active_combatant_id IS 'The combatant on turn; null before the first turn, or when that combatant was removed.';
COMMENT ON COLUMN combat_sessions.turn_history IS 'Internal: the state before each of the last turns, newest last, for previous_turn().';
COMMENT ON COLUMN combatants.has_acted IS 'Whether the combatant is done in the current round; also set for one who joined during it.';


-- Every signed-in user may update combatants, so the turn marks need a guard
-- of their own. Only API roles are checked: migrations and service_role pass.
CREATE FUNCTION guard_combatant_turn() RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    -- Joining while a turn is running: acts from the next round on.
    NEW.has_acted := EXISTS (
      SELECT 1 FROM combat_sessions s
      WHERE s.id = NEW.combat_session_id AND s.active_combatant_id IS NOT NULL
    );
  ELSIF NEW.has_acted IS DISTINCT FROM OLD.has_acted
    AND current_user IN ('anon', 'authenticated') AND NOT is_gm() THEN
    RAISE EXCEPTION 'Only a GM can change whose turn it is' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER combatants_guard_turn
  BEFORE INSERT OR UPDATE ON combatants
  FOR EACH ROW EXECUTE FUNCTION guard_combatant_turn();


-- The state of the turns as one entry of turn_history.
CREATE FUNCTION turn_snapshot(p_session combat_sessions) RETURNS JSONB
LANGUAGE sql STABLE
SET search_path = public, pg_temp
AS $$
  SELECT jsonb_build_object(
    'round', p_session.round,
    'active', p_session.active_combatant_id,
    'acted', COALESCE(
      (SELECT jsonb_object_agg(c.id, c.has_acted) FROM combatants c WHERE c.combat_session_id = p_session.id),
      '{}'::JSONB)
  );
$$;

-- Appends an entry and keeps the last 20.
CREATE FUNCTION push_turn(p_history JSONB, p_entry JSONB) RETURNS JSONB
LANGUAGE sql IMMUTABLE
SET search_path = public, pg_temp
AS $$
  SELECT CASE WHEN jsonb_array_length(p_history) >= 20 THEN p_history - 0 ELSE p_history END
    || jsonb_build_array(p_entry);
$$;


CREATE FUNCTION next_turn(p_session_id UUID) RETURNS VOID
LANGUAGE plpgsql
-- SECURITY INVOKER: RLS still applies, is_gm() is the explicit gate.
SET search_path = public, pg_temp
AS $$
DECLARE
  v_session combat_sessions;
  v_before JSONB;
  v_next UUID;
  v_round INTEGER;
BEGIN
  IF NOT is_gm() THEN
    RAISE EXCEPTION 'Only a GM can change whose turn it is' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO v_session FROM combat_sessions WHERE id = p_session_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Combat session not found' USING ERRCODE = '22023';
  END IF;
  -- Nobody can act: nothing to move on to, and no round to count.
  IF NOT EXISTS (SELECT 1 FROM combatants WHERE combat_session_id = p_session_id AND active) THEN
    RETURN;
  END IF;

  v_before := turn_snapshot(v_session);
  v_round := v_session.round;
  UPDATE combatants SET has_acted = true WHERE id = v_session.active_combatant_id;

  SELECT id INTO v_next FROM combatants
  WHERE combat_session_id = p_session_id AND active AND NOT has_acted
  ORDER BY COALESCE(initiative, 0) DESC, id LIMIT 1;

  IF v_next IS NULL THEN
    v_round := v_round + 1;
    UPDATE combatants SET has_acted = false WHERE combat_session_id = p_session_id AND has_acted;
    SELECT id INTO v_next FROM combatants
    WHERE combat_session_id = p_session_id AND active
    ORDER BY COALESCE(initiative, 0) DESC, id LIMIT 1;
  END IF;

  UPDATE combat_sessions
  SET round = v_round, active_combatant_id = v_next, turn_history = push_turn(turn_history, v_before)
  WHERE id = p_session_id;
END;
$$;


CREATE FUNCTION previous_turn(p_session_id UUID) RETURNS VOID
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
  v_history JSONB;
  v_entry JSONB;
  v_active UUID;
BEGIN
  IF NOT is_gm() THEN
    RAISE EXCEPTION 'Only a GM can change whose turn it is' USING ERRCODE = '42501';
  END IF;
  SELECT turn_history INTO v_history FROM combat_sessions WHERE id = p_session_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Combat session not found' USING ERRCODE = '22023';
  END IF;

  -- Turns of combatants who have left the fight are skipped.
  LOOP
    IF jsonb_array_length(v_history) = 0 THEN
      UPDATE combat_sessions SET turn_history = v_history WHERE id = p_session_id;
      RETURN;
    END IF;
    v_entry := v_history -> -1;
    v_history := v_history - (-1);
    v_active := (v_entry ->> 'active')::UUID;
    EXIT WHEN v_active IS NULL
      OR EXISTS (SELECT 1 FROM combatants WHERE id = v_active AND combat_session_id = p_session_id);
  END LOOP;

  -- Whoever joined since then keeps their mark.
  UPDATE combatants c SET has_acted = (v_entry -> 'acted' ->> c.id::TEXT)::BOOLEAN
  WHERE c.combat_session_id = p_session_id
    AND v_entry -> 'acted' ? c.id::TEXT
    AND c.has_acted <> (v_entry -> 'acted' ->> c.id::TEXT)::BOOLEAN;
  UPDATE combat_sessions
  SET round = (v_entry ->> 'round')::INTEGER, active_combatant_id = v_active, turn_history = v_history
  WHERE id = p_session_id;
END;
$$;


CREATE FUNCTION restart_turns(p_session_id UUID) RETURNS VOID
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
  v_session combat_sessions;
BEGIN
  IF NOT is_gm() THEN
    RAISE EXCEPTION 'Only a GM can change whose turn it is' USING ERRCODE = '42501';
  END IF;
  SELECT * INTO v_session FROM combat_sessions WHERE id = p_session_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Combat session not found' USING ERRCODE = '22023';
  END IF;
  UPDATE combat_sessions
  SET round = 1, active_combatant_id = NULL, turn_history = push_turn(turn_history, turn_snapshot(v_session))
  WHERE id = p_session_id;
  UPDATE combatants SET has_acted = false WHERE combat_session_id = p_session_id AND has_acted;
END;
$$;

REVOKE ALL ON FUNCTION next_turn(UUID), previous_turn(UUID), restart_turns(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION next_turn(UUID), previous_turn(UUID), restart_turns(UUID) TO authenticated;

COMMENT ON FUNCTION next_turn(UUID) IS
  'GM only. Marks the combatant on turn as done and moves to the next active one by initiative; after the last, starts the next round and clears every mark.';
COMMENT ON FUNCTION previous_turn(UUID) IS
  'GM only. Undoes the last next_turn() or restart_turns() of the fight (up to 20 steps).';
COMMENT ON FUNCTION restart_turns(UUID) IS
  'GM only. Back to round 1 with nobody on turn, for the next fight; previous_turn() undoes it.';
