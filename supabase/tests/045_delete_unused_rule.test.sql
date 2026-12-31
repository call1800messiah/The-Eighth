\set ON_ERROR_STOP 1
\set QUIET 1
\set gm '\'00000000-0000-4000-8000-00000000000a\''
\set p1 '\'00000000-0000-4000-8000-00000000000b\''
\set claude '\'00000000-0000-4000-8000-00000000000d\''
\set used '\'e0000000-0000-4000-8000-0000000000f1\''
\set unused '\'e0000000-0000-4000-8000-0000000000f2\''
\set seeded '\'e0000000-0000-4000-8000-0000000000f3\''
\echo '045 delete unused rule'
BEGIN;

INSERT INTO rules (id, name, category, is_static, is_custom) VALUES
  (:used, 'Mechanik', 'skill', false, true),
  (:unused, 'Mechanick', 'skill', false, true),
  (:seeded, 'Wuchtschlag', 'feat', true, false);
INSERT INTO people (id, name, owner_id) VALUES
  ('a0000000-0000-4000-8000-0000000000f1', 'Hidden one', :gm),
  ('a0000000-0000-4000-8000-0000000000f2', 'Hidden two', :gm);
INSERT INTO person_skills (person_id, rule_id, value) VALUES
  ('a0000000-0000-4000-8000-0000000000f1', :used, 5),
  ('a0000000-0000-4000-8000-0000000000f2', :used, 7);

-- A player learns that a hidden character has the rule, not how many do.
SELECT test.login(:p1);
SELECT test.eq((SELECT count(*)::INT FROM people WHERE name LIKE 'Hidden%'), 0, 'the holders are hidden from the player');
SELECT test.eq(rule_usage(:used), '{"used": true, "count": null}'::JSONB, 'a player sees that a rule is in use, without the number');
SELECT test.eq(rule_usage(:unused), '{"used": false, "count": null}'::JSONB, 'a player sees that a rule is not in use');
SELECT test.denied(format('SELECT rule_holder_count(%L)', 'e0000000-0000-4000-8000-0000000000f1'), 'a player cannot ask for the number');
SELECT test.eq(delete_rule(:used), false, 'a rule in use stays');
SELECT test.eq((SELECT count(*)::INT FROM rules WHERE id = :used), 1, 'and is still there');
SELECT test.eq(delete_rule(:unused), true, 'a player deletes an unused rule');
SELECT test.eq((SELECT count(*)::INT FROM rules WHERE id = :unused), 0, 'and it is gone');

SELECT test.login(:gm);
SELECT test.eq(rule_usage(:used), '{"used": true, "count": 2}'::JSONB, 'the GM sees how many have it');
SELECT test.eq(delete_rule(:used), false, 'the GM cannot delete a rule in use either');
SELECT test.eq((SELECT count(*)::INT FROM person_skills WHERE rule_id = :used), 2, 'nobody lost the rule');
SELECT test.eq(delete_rule(:seeded), true, 'an unused seeded rule can be deleted');

SELECT test.login(:claude);
SELECT test.denied(format('SELECT delete_rule(%L)', 'e0000000-0000-4000-8000-0000000000f1'), 'the assistant cannot delete a rule');
SELECT test.login(NULL);
SELECT test.denied(format('SELECT delete_rule(%L)', 'e0000000-0000-4000-8000-0000000000f1'), 'anon cannot delete a rule');
SELECT test.denied(format('SELECT rule_usage(%L)', 'e0000000-0000-4000-8000-0000000000f1'), 'anon cannot ask for usage');

ROLLBACK;
