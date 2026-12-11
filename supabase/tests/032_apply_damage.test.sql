\set ON_ERROR_STOP 1
\set QUIET 1
\set gm '\'00000000-0000-4000-8000-00000000000a\''
\set p1 '\'00000000-0000-4000-8000-00000000000b\''
\set claude '\'00000000-0000-4000-8000-00000000000d\''
\set s1 '\'c0000000-0000-4000-8000-0000000000d1\''
\set atk '\'d0000000-0000-4000-8000-0000000000d1\''
\set orc '\'d0000000-0000-4000-8000-0000000000d2\''
\set wirt '\'d0000000-0000-4000-8000-0000000000d3\''
\set bare '\'d0000000-0000-4000-8000-0000000000d4\''
\set npc '\'a0000000-0000-4000-8000-0000000000d1\''
\set r1 '\'f0000000-0000-4000-8000-0000000000d1\''
\set r2 '\'f0000000-0000-4000-8000-0000000000d2\''
\set r3 '\'f0000000-0000-4000-8000-0000000000d3\''
\set r4 '\'f0000000-0000-4000-8000-0000000000d4\''
\set r5 '\'f0000000-0000-4000-8000-0000000000d5\''
\set r6 '\'f0000000-0000-4000-8000-0000000000d6\''
\set r7 '\'f0000000-0000-4000-8000-0000000000d7\''
\echo '032 apply damage'
BEGIN;

SELECT test.login(:gm);
INSERT INTO people (id, name, owner_id) VALUES (:npc, 'Wirt', :gm);
INSERT INTO person_attributes (person_id, type, current, max) VALUES (:npc, 'lep', 30, 30);
INSERT INTO combat_sessions (id, name) VALUES (:s1, 'Eins');
INSERT INTO combatants (id, combat_session_id, name) VALUES (:atk, :s1, 'Angreifer'), (:orc, :s1, 'Ork'), (:bare, :s1, 'Geist');
INSERT INTO combatants (id, combat_session_id, person_id) VALUES (:wirt, :s1, :npc);
INSERT INTO combatant_attributes (combatant_id, type, current, max) VALUES (:orc, 'lep', 30, 30);

-- Players roll damage; the GM decides.
SELECT test.login(:p1);
INSERT INTO rolls (id, type, owner_id, combatant_id, target_combatant_id, name, damage_status) VALUES
  (:r1, 'damage', :p1, :atk, :orc, 'Schwert', 'pending'),
  (:r2, 'damage', :p1, :atk, :wirt, 'Schwert', 'pending'),
  (:r3, 'damage', :p1, :atk, :orc, 'Schwert', 'pending'),
  (:r4, 'damage', :p1, :atk, :orc, 'Schwert', 'pending'),
  (:r5, 'damage', :p1, :atk, :bare, 'Schwert', 'pending'),
  (:r6, 'damage', :p1, :atk, :orc, 'Schwert', 'pending'),
  (:r7, 'damage', :p1, :atk, :orc, 'Schwert', 'pending');

SELECT test.denied(format('SELECT apply_damage(%L, 5)', 'f0000000-0000-4000-8000-0000000000d1'), 'a player cannot apply damage');
SELECT test.login(:claude);
SELECT test.denied(format('SELECT apply_damage(%L, 5)', 'f0000000-0000-4000-8000-0000000000d1'), 'the assistant cannot apply damage');

SELECT test.login(:gm);
SELECT apply_damage(:r1, 9);
SELECT test.eq((SELECT current FROM combatant_attributes WHERE combatant_id = :orc AND type = 'lep'), 21, 'enemy lep 30 - 9 = 21');
SELECT test.eq((SELECT damage_status FROM rolls WHERE id = :r1), 'applied', 'status applied');
SELECT test.eq((SELECT damage_applied FROM rolls WHERE id = :r1), 9, 'damage_applied stored');

SELECT apply_damage(:r2, 12);
SELECT test.eq((SELECT current FROM person_attributes WHERE person_id = :npc AND type = 'lep'), 18, 'person lep drops');
SELECT test.eq((SELECT current FROM combatant_attributes WHERE combatant_id = :wirt AND type = 'lep'), 18, 'the combatant copy follows');

-- Same roll again, and a rejected one
DO $$ BEGIN
  PERFORM apply_damage('f0000000-0000-4000-8000-0000000000d1', 3); -- r1
  RAISE EXCEPTION 'FAIL applying twice was allowed';
EXCEPTION WHEN invalid_parameter_value THEN RAISE NOTICE 'ok   an applied roll cannot be applied again';
END $$;
SELECT test.eq((SELECT current FROM combatant_attributes WHERE combatant_id = :orc AND type = 'lep'), 21, 'lep unchanged by the refused call');
UPDATE rolls SET damage_status = 'rejected' WHERE id = :r7;
DO $$ BEGIN
  PERFORM apply_damage('f0000000-0000-4000-8000-0000000000d7', 3); -- r7
  RAISE EXCEPTION 'FAIL applying a rejected roll was allowed';
EXCEPTION WHEN invalid_parameter_value THEN RAISE NOTICE 'ok   a rejected roll cannot be applied';
END $$;

-- Two pending requests on one target: LE may go negative
SELECT apply_damage(:r3, 25);
SELECT apply_damage(:r4, 10);
SELECT test.eq((SELECT current FROM combatant_attributes WHERE combatant_id = :orc AND type = 'lep'), -14, 'lep goes negative (21 - 25 - 10)');

-- Target without lep
DO $$ BEGIN
  PERFORM apply_damage('f0000000-0000-4000-8000-0000000000d5', 3); -- r5
  RAISE EXCEPTION 'FAIL target without lep was allowed';
EXCEPTION WHEN invalid_parameter_value THEN RAISE NOTICE 'ok   a target without lep is refused';
END $$;
SELECT test.eq((SELECT damage_status FROM rolls WHERE id = :r5), 'pending', 'that roll stays pending');

-- Target deleted
DELETE FROM combatants WHERE id = :orc;
DO $$ BEGIN
  PERFORM apply_damage('f0000000-0000-4000-8000-0000000000d6', 3); -- r6
  RAISE EXCEPTION 'FAIL deleted target was allowed';
EXCEPTION WHEN invalid_parameter_value THEN RAISE NOTICE 'ok   a deleted target is refused';
END $$;

-- Negative damage and unknown roll
DO $$ BEGIN
  PERFORM apply_damage('f0000000-0000-4000-8000-0000000000d2', -1); -- r2 (already applied, but the damage check comes first)
  RAISE EXCEPTION 'FAIL negative damage was allowed';
EXCEPTION WHEN invalid_parameter_value THEN RAISE NOTICE 'ok   negative damage is refused';
END $$;
DO $$ BEGIN
  PERFORM apply_damage('f0000000-0000-4000-8000-0000000000ff', 1);
  RAISE EXCEPTION 'FAIL unknown roll was allowed';
EXCEPTION WHEN invalid_parameter_value THEN RAISE NOTICE 'ok   an unknown roll is refused';
END $$;

ROLLBACK;
