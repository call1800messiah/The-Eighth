-- Players set the initiative of their own characters only (#116). Additive.
--
-- Combatants stay open to every signed-in user (002), so initiative gets a
-- guard, like has_acted in 041. Whose character it is comes from the
-- combatant's person, so that link is guarded too: otherwise a player could
-- first point a combatant at their own character. Only API roles are checked:
-- migrations and service_role pass.

CREATE FUNCTION guard_combatant_initiative() RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF current_user NOT IN ('anon', 'authenticated') OR is_gm() THEN
    RETURN NEW;
  END IF;
  IF NEW.person_id IS DISTINCT FROM OLD.person_id THEN
    RAISE EXCEPTION 'Only a GM can change who a combatant is' USING ERRCODE = '42501';
  END IF;
  IF NEW.initiative IS DISTINCT FROM OLD.initiative
    AND (OLD.person_id IS NULL OR NOT is_entity_owner('person', OLD.person_id)) THEN
    RAISE EXCEPTION 'Only a GM or the owner of the character can change its initiative' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER combatants_guard_initiative
  BEFORE UPDATE ON combatants
  FOR EACH ROW EXECUTE FUNCTION guard_combatant_initiative();
