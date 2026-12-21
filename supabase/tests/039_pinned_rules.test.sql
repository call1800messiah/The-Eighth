\set ON_ERROR_STOP 1
\set QUIET 1
\set gm '\'00000000-0000-4000-8000-00000000000a\''
\set p1 '\'00000000-0000-4000-8000-00000000000b\''
\set p2 '\'00000000-0000-4000-8000-00000000000c\''
\set claude '\'00000000-0000-4000-8000-00000000000d\''
\set shown '\'e3900000-0000-4000-8000-000000000001\''
\set hidden '\'e3900000-0000-4000-8000-000000000002\''
\set rule '\'e3900000-0000-4000-8000-000000000011\''
\set rule2 '\'e3900000-0000-4000-8000-000000000012\''
\echo '039 pinned rules'
BEGIN;

-- ── Fixture: a person shared with p1, a hidden one, two rules ─────────────
SELECT test.login(:gm);
INSERT INTO people (id, name) VALUES (:shown, 'Katun'), (:hidden, 'Verborgen');
INSERT INTO document_access (entity_type, entity_id, user_id) VALUES ('person', :shown, :p1);
INSERT INTO rules (id, category, name, is_custom) VALUES (:rule, 'skill', 'Mechanik', true), (:rule2, 'skill', 'Alchimie', true);

-- ── A player pins on a person they see ────────────────────────────────────
SELECT test.login(:p1);
INSERT INTO pinned_rules (person_id, rule_id) VALUES (:shown, :rule);
SELECT test.eq((SELECT count(*) FROM pinned_rules), 1::BIGINT, 'a player sees their own pin');
SELECT test.eq((SELECT user_id FROM pinned_rules), :p1::UUID, 'owned by them by default');
SELECT test.eq(
  test.affected(format('UPDATE pinned_rules SET rule_id = %L WHERE rule_id = %L', :rule2, :rule)),
  0, 'a pin cannot be changed, only added or removed');
SELECT test.denied(
  format('INSERT INTO pinned_rules (user_id, person_id, rule_id) VALUES (%L, %L, %L)', :p2, :shown, :rule2),
  'a player cannot pin for someone else');
SELECT test.denied(
  format('INSERT INTO pinned_rules (person_id, rule_id) VALUES (%L, %L)', :hidden, :rule),
  'a player cannot pin on a person hidden from them');

SELECT test.eq(
  (SELECT count(*) FROM pg_indexes WHERE tablename = 'pinned_rules'
     AND indexdef LIKE 'CREATE UNIQUE INDEX%(user_id, person_id, rule_id)'),
  1::BIGINT, 'a user pins a rule on a character once');
-- Realtime sends a DELETE's primary key to every subscriber unchecked: the
-- key must not say who pinned what on which character.
SELECT test.eq(
  (SELECT array_agg(a.attname::TEXT) FROM pg_index i
     JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = ANY (i.indkey)
   WHERE i.indrelid = 'pinned_rules'::regclass AND i.indisprimary),
  ARRAY['id'], 'the primary key is a surrogate id');

-- ── Pins are private ──────────────────────────────────────────────────────
SELECT test.login(:p2);
SELECT test.eq((SELECT count(*) FROM pinned_rules), 0::BIGINT, 'another player sees no pin');
SELECT test.eq(
  test.affected(format('DELETE FROM pinned_rules WHERE user_id = %L', :p1)),
  0, 'another player cannot remove it');
SELECT test.login(:gm);
SELECT test.eq((SELECT count(*) FROM pinned_rules), 0::BIGINT, 'a GM sees no one else''s pin');

-- ── The assistant and anon ────────────────────────────────────────────────
SELECT test.login(:claude);
SELECT test.eq((SELECT count(*) FROM pinned_rules), 0::BIGINT, 'the assistant sees no pin');
SELECT test.denied(
  format('INSERT INTO pinned_rules (person_id, rule_id) VALUES (%L, %L)', :shown, :rule),
  'the assistant cannot pin');
SELECT test.login(NULL);
SELECT test.denied('SELECT * FROM pinned_rules', 'anon cannot read pins');

-- ── Removing ──────────────────────────────────────────────────────────────
SELECT test.login(:p1);
INSERT INTO pinned_rules (person_id, rule_id) VALUES (:shown, :rule2);
SELECT test.eq(
  test.affected(format('DELETE FROM pinned_rules WHERE rule_id = %L', :rule2)),
  1, 'a player removes their own pin');

-- ── Deleting the rule or the person removes the pins ──────────────────────
INSERT INTO pinned_rules (person_id, rule_id) VALUES (:shown, :rule2);
SELECT test.login(:gm);
DELETE FROM rules WHERE id = :rule2;
SELECT test.login(:p1);
SELECT test.eq((SELECT count(*) FROM pinned_rules WHERE rule_id = :rule2), 0::BIGINT, 'deleting the rule removes its pins');
SELECT test.login(:gm);
DELETE FROM people WHERE id = :shown;
SELECT test.login(:p1);
SELECT test.eq((SELECT count(*) FROM pinned_rules), 0::BIGINT, 'deleting the person removes its pins');

ROLLBACK;
