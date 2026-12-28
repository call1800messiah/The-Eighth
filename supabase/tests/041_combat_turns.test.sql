\set ON_ERROR_STOP 1
\set QUIET 1
\set gm '\'00000000-0000-4000-8000-00000000000a\''
\set p1 '\'00000000-0000-4000-8000-00000000000b\''
\set claude '\'00000000-0000-4000-8000-00000000000d\''
\set s1 '\'c0000000-0000-4000-8000-000000000411\''
\set a '\'d0000000-0000-4000-8000-000000000411\''
\set b '\'d0000000-0000-4000-8000-000000000412\''
\set c '\'d0000000-0000-4000-8000-000000000413\''
\set down '\'d0000000-0000-4000-8000-000000000414\''
\set late '\'d0000000-0000-4000-8000-000000000415\''
\echo '041 combat turns'
BEGIN;

-- "3 b": round and first letter of whoever is on turn; "-" for nobody.
CREATE FUNCTION test.turn() RETURNS TEXT LANGUAGE sql AS $$
  SELECT s.round || ' ' || COALESCE(c.name, '-')
  FROM combat_sessions s LEFT JOIN combatants c ON c.id = s.active_combatant_id
  WHERE s.id = 'c0000000-0000-4000-8000-000000000411';
$$;
CREATE FUNCTION test.acted() RETURNS TEXT LANGUAGE sql AS $$
  SELECT COALESCE(string_agg(name, ',' ORDER BY name), '') FROM combatants
  WHERE combat_session_id = 'c0000000-0000-4000-8000-000000000411' AND has_acted;
$$;
GRANT USAGE ON SCHEMA test TO authenticated;
GRANT EXECUTE ON FUNCTION test.turn(), test.acted() TO authenticated;

SELECT test.login(:gm);
INSERT INTO combat_sessions (id, name) VALUES (:s1, 'Eins');
SELECT next_turn(:s1);
SELECT test.eq(test.turn(), '1 -', 'an empty fight has no turns');

INSERT INTO combatants (id, combat_session_id, name, initiative, active) VALUES
  (:a, :s1, 'a', 18, true), (:b, :s1, 'b', 12, true), (:c, :s1, 'c', 12, true), (:down, :s1, 'down', 30, false);
SELECT test.eq(test.acted(), '', 'combatants added before the first turn have not acted');

SELECT next_turn(:s1);
SELECT test.eq(test.turn(), '1 a', 'the first turn goes to the highest initiative, skipping who is down');
SELECT next_turn(:s1);
SELECT test.eq(test.turn(), '1 b', 'a tie goes by id');
SELECT test.eq(test.acted(), 'a', 'whoever was on turn has acted');

INSERT INTO combatants (id, combat_session_id, name, initiative) VALUES (:late, :s1, 'late', 25);
SELECT test.eq(test.acted(), 'a,late', 'who joins during a round does not act in it');

SELECT next_turn(:s1);
SELECT test.eq(test.turn(), '1 c', 'then the next one');
SELECT next_turn(:s1);
SELECT test.eq(test.turn(), '2 late', 'after the last, the next round starts, with the newcomer');
SELECT test.eq(test.acted(), '', 'a new round clears every mark');

SELECT previous_turn(:s1);
SELECT test.eq(test.turn(), '1 c', 'back over the start of the round');
SELECT test.eq(test.acted(), 'a,b,late', 'with the marks as they were');
SELECT previous_turn(:s1);
SELECT test.eq(test.turn(), '1 b', 'back once more');
SELECT test.eq(test.acted(), 'a,late', 'the newcomer keeps the mark');
SELECT next_turn(:s1);

-- Players read the turns and change nothing about them.
SELECT test.login(:p1);
SELECT test.eq(test.turn(), '1 c', 'a player sees the round and who is on turn');
SELECT test.denied('SELECT next_turn(''c0000000-0000-4000-8000-000000000411'')', 'a player cannot move on');
SELECT test.denied('SELECT previous_turn(''c0000000-0000-4000-8000-000000000411'')', 'a player cannot go back');
SELECT test.denied('SELECT restart_turns(''c0000000-0000-4000-8000-000000000411'')', 'a player cannot restart');
SELECT test.denied('UPDATE combatants SET has_acted = false WHERE id = ''d0000000-0000-4000-8000-000000000411''',
  'a player cannot change has_acted');
UPDATE combat_sessions SET round = 9, active_combatant_id = NULL WHERE id = :s1;
SELECT test.eq(test.turn(), '1 c', 'a player cannot change the round or who is on turn');
UPDATE combatants SET initiative = 19 WHERE id = :a;
SELECT test.eq((SELECT initiative FROM combatants WHERE id = :a), 19, 'a player can still update a combatant');
INSERT INTO combatants (combat_session_id, name, has_acted) VALUES (:s1, 'player', false);
SELECT test.eq((SELECT has_acted FROM combatants WHERE name = 'player'), true, 'a player cannot join as not having acted');
-- Removing whoever is on turn is open to players and clears the turn.
DELETE FROM combatants WHERE id = :c;
SELECT test.eq(test.turn(), '1 -', 'removing the combatant on turn leaves nobody on turn');

SELECT test.login(:claude);
SELECT test.denied('SELECT next_turn(''c0000000-0000-4000-8000-000000000411'')', 'the assistant cannot move on');

SELECT test.login(:gm);
SELECT next_turn(:s1);
SELECT test.eq(test.turn(), '2 late', 'moving on works with nobody on turn');
SELECT previous_turn(:s1);
SELECT previous_turn(:s1);
SELECT test.eq(test.turn(), '1 b', 'turns of combatants who left are skipped');

SELECT restart_turns(:s1);
SELECT test.eq(test.turn(), '1 -', 'restarting goes back to round 1');
SELECT test.eq(test.acted(), '', 'and clears every mark');
SELECT previous_turn(:s1);
SELECT test.eq(test.turn(), '1 b', 'and can be undone');

UPDATE combat_sessions SET turn_history = '[]' WHERE id = :s1;
SELECT previous_turn(:s1);
SELECT test.eq(test.turn(), '1 b', 'nothing to undo changes nothing');

SELECT next_turn(:s1) FROM generate_series(1, 60);
SELECT test.eq((SELECT jsonb_array_length(turn_history) FROM combat_sessions WHERE id = :s1), 20, 'the history is bounded');

ROLLBACK;
