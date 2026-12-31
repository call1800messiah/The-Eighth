-- ============================================================================
-- 046: person_pins — people a user pinned to their Übersicht (#123)
-- ============================================================================
-- The person page has a pin, the Übersicht shows the pinned people under
-- "Angepinnt". Pins are personal: each user sees, adds and removes only their
-- own, only for people they can see. GMs get no special access; the assistant
-- (Claude) none at all.
--
-- Single campaign: gets a campaign_id with multi-campaign support.
--
-- Additive. On an existing database apply it alone:
--   psql -1 -v ON_ERROR_STOP=1 -f 046_person_pins.sql
-- ============================================================================

-- A surrogate key, as in pinned_rules (039): realtime sends a DELETE's primary
-- key to every subscriber without checking RLS, so the key must not say who
-- pinned whom.
CREATE TABLE person_pins (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID NOT NULL DEFAULT auth.uid() REFERENCES users(id) ON DELETE CASCADE,
  person_id  UUID NOT NULL REFERENCES people(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, person_id)
);

CREATE INDEX person_pins_person_id_idx ON person_pins (person_id);

COMMENT ON TABLE person_pins IS
  'People a user pinned to their Übersicht; private to that user.';

ALTER TABLE person_pins ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON person_pins FROM anon;

-- The subqueries on people run under the user's own RLS: a pin on a person who
-- was hidden again is not shown, and comes back when the person does.
CREATE POLICY person_pins_select_policy ON person_pins
  FOR SELECT TO authenticated
  USING (
    user_id = (SELECT auth.uid())
    AND EXISTS (SELECT 1 FROM people WHERE people.id = person_pins.person_id)
  );

CREATE POLICY person_pins_insert_policy ON person_pins
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND EXISTS (SELECT 1 FROM people WHERE people.id = person_pins.person_id)
  );

CREATE POLICY person_pins_delete_policy ON person_pins
  FOR DELETE TO authenticated USING (user_id = (SELECT auth.uid()));

-- No update policy: a pin is added or removed, never changed.

-- Like every table since 013: the assistant writes nothing here.
CREATE POLICY person_pins_assistant_no_insert ON person_pins
  AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK ((SELECT NOT is_assistant()));
CREATE POLICY person_pins_assistant_no_update ON person_pins
  AS RESTRICTIVE FOR UPDATE TO authenticated USING ((SELECT NOT is_assistant()));
CREATE POLICY person_pins_assistant_no_delete ON person_pins
  AS RESTRICTIVE FOR DELETE TO authenticated USING ((SELECT NOT is_assistant()));

ALTER PUBLICATION supabase_realtime ADD TABLE person_pins;
