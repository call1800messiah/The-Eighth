\set ON_ERROR_STOP 1
\set QUIET 1
\set gm '\'00000000-0000-4000-8000-00000000000a\''
\set p1 '\'00000000-0000-4000-8000-00000000000b\''
\set p2 '\'00000000-0000-4000-8000-00000000000c\''
\set s1 '\'c0000000-0000-4000-8000-0000000000c1\''
\set c1 '\'d0000000-0000-4000-8000-0000000000c1\''
\set c2 '\'d0000000-0000-4000-8000-0000000000c2\''
\echo '031 attack rolls'
BEGIN;

SELECT test.login(:gm);
INSERT INTO combat_sessions (id, name) VALUES (:s1, 'Eins');
INSERT INTO combatants (id, combat_session_id, name) VALUES (:c1, :s1, 'Angreifer'), (:c2, :s1, 'Ziel');

-- ── Attack rolls carry their combatant and target ─────────────────────────
SELECT test.login(:p1);
INSERT INTO rolls (type, owner_id, combatant_id, target_combatant_id, name, roll, attribute, modifier, damage_status)
  VALUES ('attack', :p1, :c1, :c2, 'Schwert', 7, 12, 2, 'pending');
SELECT test.eq((SELECT count(*) FROM rolls WHERE type = 'attack' AND combatant_id = :c1 AND damage_status = 'pending'), 1::BIGINT, 'a player logs an attack roll');
INSERT INTO rolls (type, owner_id, combatant_id) VALUES ('parry', :p1, :c2);
INSERT INTO rolls (type, owner_id, confirmation, hit_location, damage_applied, damage_status)
  VALUES ('damage', :p1, 14, 'Kopf', 9, 'applied');
SELECT test.eq((SELECT count(*) FROM rolls WHERE confirmation = 14 AND hit_location = 'Kopf' AND damage_applied = 9), 1::BIGINT, 'confirmation, hit location and applied damage are stored');

DO $$ BEGIN
  INSERT INTO rolls (type, owner_id, damage_status) VALUES ('attack', '00000000-0000-4000-8000-00000000000b', 'maybe');
  RAISE EXCEPTION 'FAIL unknown damage_status was allowed';
EXCEPTION WHEN check_violation THEN RAISE NOTICE 'ok   damage_status must be pending, applied, rejected or null';
END $$;

-- ── Visibility is unchanged ───────────────────────────────────────────────
SELECT test.login(:p2);
SELECT test.eq((SELECT count(*) FROM rolls), 0::BIGINT, 'another player sees none of them');
SELECT test.login(:p1);
SELECT test.eq((SELECT count(*) FROM rolls), 3::BIGINT, 'the owner sees their rolls');
SELECT test.login(:gm);
SELECT test.eq((SELECT count(*) FROM rolls), 3::BIGINT, 'the GM sees all rolls');

-- ── Deleting a combatant keeps the roll ───────────────────────────────────
DELETE FROM combatants WHERE id IN (:c1, :c2);
SELECT test.eq((SELECT count(*) FROM rolls WHERE type = 'attack' AND combatant_id IS NULL AND target_combatant_id IS NULL), 1::BIGINT, 'deleting the combatants nulls both references');
SELECT test.eq((SELECT count(*) FROM rolls), 3::BIGINT, 'no roll is deleted with them');

-- ── Crit rules ────────────────────────────────────────────────────────────
RESET ROLE;
INSERT INTO rules_config (tenant, edition, addable_rule_types) VALUES ('the-eighth', 4, '{}')
  ON CONFLICT (tenant) DO NOTHING;
SELECT test.eq((SELECT combat_roll_rules #>> '{critical,values}' FROM rules_config WHERE tenant = 'the-eighth'), '[1]', 'default critical values');
SELECT test.eq((SELECT combat_roll_rules #>> '{fumble,label}' FROM rules_config WHERE tenant = 'the-eighth'), 'Patzer', 'default fumble label');
SELECT test.eq((SELECT combat_roll_rules #>> '{critical,parryLabel}' FROM rules_config WHERE tenant = 'the-eighth'), 'Glückliche Parade', 'default parry label');

UPDATE rules_config SET combat_roll_rules =
  '{"critical": {"values": [1, 2], "label": "Treffer", "confirm": false}, "fumble": {"values": [19, 20], "label": "Patzer", "confirm": true}}'
  WHERE tenant = 'the-eighth';
SELECT test.eq((SELECT combat_roll_rules #>> '{fumble,values}' FROM rules_config WHERE tenant = 'the-eighth'), '[19, 20]', 'valid rules are accepted without parryLabel');

DO $$ BEGIN
  UPDATE rules_config SET combat_roll_rules = '{"critical": {"values": []}}';
  RAISE EXCEPTION 'FAIL empty rules were allowed';
EXCEPTION WHEN check_violation THEN RAISE NOTICE 'ok   incomplete rules are refused';
END $$;
DO $$ BEGIN
  UPDATE rules_config SET combat_roll_rules =
    '{"critical": {"values": [1], "label": "A", "confirm": true}, "fumble": {"values": [21], "label": "P", "confirm": true}}';
  RAISE EXCEPTION 'FAIL value 21 was allowed';
EXCEPTION WHEN check_violation THEN RAISE NOTICE 'ok   values stay within 1-20';
END $$;
DO $$ BEGIN
  UPDATE rules_config SET combat_roll_rules =
    '{"critical": {"values": [1.5], "label": "A", "confirm": true}, "fumble": {"values": [20], "label": "P", "confirm": true}}';
  RAISE EXCEPTION 'FAIL fractional value was allowed';
EXCEPTION WHEN check_violation THEN RAISE NOTICE 'ok   values are integers';
END $$;
DO $$ BEGIN
  UPDATE rules_config SET combat_roll_rules =
    '{"critical": {"values": [1], "label": "A", "confirm": "yes"}, "fumble": {"values": [20], "label": "P", "confirm": true}}';
  RAISE EXCEPTION 'FAIL non-boolean confirm was allowed';
EXCEPTION WHEN check_violation THEN RAISE NOTICE 'ok   confirm is a boolean';
END $$;
ROLLBACK;
