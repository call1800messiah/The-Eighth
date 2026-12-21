-- ============================================================================
-- 039: pinned_rules — talents, spells and liturgies a user pinned on a character
-- ============================================================================
-- The values component (Werte tab, Held panel) shows pinned rules in an
-- "Angeheftet" group at the top. Pins are personal: each user sees, adds
-- and removes only their own, only on characters they can see. GMs get no
-- special access; the assistant (Claude) none at all.
--
-- Additive. On an existing database apply it alone:
--   psql -1 -v ON_ERROR_STOP=1 -f 039_pinned_rules.sql
-- ============================================================================

-- A surrogate key: realtime sends a DELETE's primary key to every
-- subscriber without checking RLS, so the key must not say who pinned what
-- on which character.
CREATE TABLE pinned_rules (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID NOT NULL DEFAULT auth.uid() REFERENCES users(id) ON DELETE CASCADE,
  person_id  UUID NOT NULL REFERENCES people(id) ON DELETE CASCADE,
  rule_id    UUID NOT NULL REFERENCES rules(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, person_id, rule_id)
);

COMMENT ON TABLE pinned_rules IS
  'Rules (talents, spells, liturgies) a user pinned on a character, shown first in the values; private to that user.';

ALTER TABLE pinned_rules ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON pinned_rules FROM anon;

CREATE POLICY pinned_rules_select_policy ON pinned_rules
  FOR SELECT TO authenticated USING (user_id = (SELECT auth.uid()));

-- Only on a character the user can see (people RLS), so a pin never tells
-- them that a hidden character exists.
CREATE POLICY pinned_rules_insert_policy ON pinned_rules
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = (SELECT auth.uid())
    AND EXISTS (SELECT 1 FROM people WHERE people.id = pinned_rules.person_id)
  );

CREATE POLICY pinned_rules_delete_policy ON pinned_rules
  FOR DELETE TO authenticated USING (user_id = (SELECT auth.uid()));

-- No update policy: a pin is added or removed, never changed.

-- Like every table since 013: the assistant writes nothing here.
CREATE POLICY pinned_rules_assistant_no_insert ON pinned_rules
  AS RESTRICTIVE FOR INSERT TO authenticated WITH CHECK ((SELECT NOT is_assistant()));
CREATE POLICY pinned_rules_assistant_no_update ON pinned_rules
  AS RESTRICTIVE FOR UPDATE TO authenticated USING ((SELECT NOT is_assistant()));
CREATE POLICY pinned_rules_assistant_no_delete ON pinned_rules
  AS RESTRICTIVE FOR DELETE TO authenticated USING ((SELECT NOT is_assistant()));

-- A pin made in the panel shows on the Werte tab in another tab or device.
ALTER PUBLICATION supabase_realtime ADD TABLE pinned_rules;
