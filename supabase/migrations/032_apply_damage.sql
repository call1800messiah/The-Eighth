-- Confirmed damage requests (#84): a damage roll aimed at a combatant stays
-- 'pending' until a GM applies it. apply_damage() takes the TP off the target's
-- LeP and marks the roll applied in one transaction, so two requests on one
-- target add up and a roll is never applied twice. LeP may go negative.

CREATE FUNCTION apply_damage(p_roll_id UUID, p_damage INTEGER)
RETURNS VOID
LANGUAGE plpgsql
-- SECURITY INVOKER: RLS still applies, is_gm() is the explicit gate.
SET search_path = public, pg_temp
AS $$
DECLARE
  v_status TEXT;
  v_target UUID;
  v_person UUID;
  v_rows INTEGER;
BEGIN
  IF NOT is_gm() THEN
    RAISE EXCEPTION 'Only a GM can apply damage' USING ERRCODE = '42501';
  END IF;
  IF p_damage IS NULL OR p_damage < 0 THEN
    RAISE EXCEPTION 'Damage cannot be negative' USING ERRCODE = '22023';
  END IF;

  SELECT r.damage_status, r.target_combatant_id INTO v_status, v_target
  FROM rolls r WHERE r.id = p_roll_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Roll not found' USING ERRCODE = '22023';
  END IF;
  IF v_status IS DISTINCT FROM 'pending' THEN
    RAISE EXCEPTION 'Already handled' USING ERRCODE = '22023';
  END IF;
  IF v_target IS NULL THEN
    RAISE EXCEPTION 'Target cannot take damage' USING ERRCODE = '22023';
  END IF;

  SELECT c.person_id INTO v_person FROM combatants c WHERE c.id = v_target;

  IF v_person IS NOT NULL THEN
    -- Migration 030's trigger carries the change over to the combatant's copy.
    UPDATE person_attributes SET current = current - p_damage
    WHERE person_id = v_person AND type = 'lep';
  ELSE
    UPDATE combatant_attributes SET current = current - p_damage
    WHERE combatant_id = v_target AND type = 'lep';
  END IF;
  GET DIAGNOSTICS v_rows = ROW_COUNT;
  IF v_rows = 0 THEN
    RAISE EXCEPTION 'Target cannot take damage' USING ERRCODE = '22023';
  END IF;

  UPDATE rolls SET damage_status = 'applied', damage_applied = p_damage WHERE id = p_roll_id;
END;
$$;

GRANT EXECUTE ON FUNCTION apply_damage(UUID, INTEGER) TO authenticated;

COMMENT ON FUNCTION apply_damage(UUID, INTEGER) IS
  'GM only. Takes p_damage off the LeP of the target of a pending damage roll (the person''s lep for a person combatant, else the combatant''s own), may go below zero, and marks the roll applied with damage_applied = p_damage. Refuses a roll that is not pending, has no target or a target without lep, and negative damage.';
