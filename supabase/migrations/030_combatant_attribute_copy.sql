-- A person in a fight keeps a copy of its pool attributes (lep, aup, asp, kep)
-- in combatant_attributes, the table players can read. person_attributes is
-- hidden from players for NPCs, so without the copy they could not see a
-- health state for them (#83).
--
-- * Adding a person combatant copies the person's current pools.
-- * Changing or removing a pool on the person follows into every combatant of
--   that person, in every session.
-- Both run as SECURITY DEFINER because the player who adds the combatant
-- cannot read person_attributes.
-- * Combatants that already exist get their copy once, from
--   backfill_person_pool_copies(), which this migration calls at the end.

CREATE FUNCTION copy_person_pools_to_combatant() RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.person_id IS NULL THEN
    RETURN NEW;
  END IF;
  INSERT INTO combatant_attributes (combatant_id, type, current, max)
  SELECT NEW.id, pa.type, pa.current, pa.max
  FROM person_attributes pa
  WHERE pa.person_id = NEW.person_id AND pa.type = ANY (ARRAY['lep', 'aup', 'asp', 'kep'])
  ON CONFLICT (combatant_id, type) DO UPDATE SET current = EXCLUDED.current, max = EXCLUDED.max;
  RETURN NEW;
END;
$$;

CREATE FUNCTION sync_person_pools_to_combatants() RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.type = ANY (ARRAY['lep', 'aup', 'asp', 'kep']) THEN
      DELETE FROM combatant_attributes ca
      USING combatants c
      WHERE ca.combatant_id = c.id AND c.person_id = OLD.person_id AND ca.type = OLD.type;
    END IF;
    RETURN OLD;
  END IF;

  IF NEW.type = ANY (ARRAY['lep', 'aup', 'asp', 'kep']) THEN
    INSERT INTO combatant_attributes (combatant_id, type, current, max)
    SELECT c.id, NEW.type, NEW.current, NEW.max
    FROM combatants c
    WHERE c.person_id = NEW.person_id
    ON CONFLICT (combatant_id, type) DO UPDATE SET current = EXCLUDED.current, max = EXCLUDED.max;
  END IF;
  RETURN NEW;
END;
$$;

COMMENT ON FUNCTION copy_person_pools_to_combatant() IS 'Trigger on combatants: copies the person''s lep/aup/asp/kep into combatant_attributes so players can see them.';
COMMENT ON FUNCTION sync_person_pools_to_combatants() IS 'Trigger on person_attributes: keeps the lep/aup/asp/kep copies of every combatant of that person in step, or removes them.';

CREATE TRIGGER combatants_copy_person_pools
  AFTER INSERT ON combatants
  FOR EACH ROW EXECUTE FUNCTION copy_person_pools_to_combatant();

CREATE TRIGGER person_attributes_sync_combatants
  AFTER INSERT OR UPDATE OF current, max OR DELETE ON person_attributes
  FOR EACH ROW EXECUTE FUNCTION sync_person_pools_to_combatants();

CREATE FUNCTION backfill_person_pool_copies() RETURNS BIGINT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  copied BIGINT;
BEGIN
  INSERT INTO combatant_attributes (combatant_id, type, current, max)
  SELECT c.id, pa.type, pa.current, pa.max
  FROM combatants c
  JOIN person_attributes pa ON pa.person_id = c.person_id
  WHERE c.person_id IS NOT NULL AND pa.type = ANY (ARRAY['lep', 'aup', 'asp', 'kep'])
  ON CONFLICT (combatant_id, type) DO UPDATE SET current = EXCLUDED.current, max = EXCLUDED.max;
  GET DIAGNOSTICS copied = ROW_COUNT;
  RETURN copied;
END;
$$;

COMMENT ON FUNCTION backfill_person_pool_copies() IS 'Copies lep/aup/asp/kep of every person combatant from person_attributes into combatant_attributes (upsert). Run once by migration 030 for combatants that existed before the triggers; safe to repeat.';

REVOKE EXECUTE ON FUNCTION backfill_person_pool_copies() FROM PUBLIC, anon, authenticated;

SELECT backfill_person_pool_copies();
