-- ============================================================================
-- 033: Collaborative rules
-- ============================================================================
-- The rules table is a shared rules store: players enter the rules their
-- characters need themselves, and anyone signed in may correct any rule,
-- seeded ones included. Until now only GMs could add or edit, and only
-- custom rules.
--
-- Deleting stays GM-only (custom rules), as before. The assistant's
-- RESTRICTIVE deny policies from 013 still keep Claude from writing, and
-- `TO authenticated` keeps signed-out visitors out.

DROP POLICY rules_insert_policy ON rules;
DROP POLICY rules_update_policy ON rules;

CREATE POLICY rules_insert_policy ON rules
  FOR INSERT TO authenticated
  WITH CHECK (true);

CREATE POLICY rules_update_policy ON rules
  FOR UPDATE TO authenticated
  USING (true)
  WITH CHECK (true);
