\set ON_ERROR_STOP 1
\set QUIET 1
\set gm '\'00000000-0000-4000-8000-00000000000a\''
\set p1 '\'00000000-0000-4000-8000-00000000000b\''
\set p2 '\'00000000-0000-4000-8000-00000000000c\''
\set s '\'c0000000-0000-4000-8000-000000000431\''
\set mine '\'d0000000-0000-4000-8000-000000000431\''
\set theirs '\'d0000000-0000-4000-8000-000000000432\''
\set enemy '\'d0000000-0000-4000-8000-000000000433\''
\echo '043 own initiative'
BEGIN;

INSERT INTO people (id, name, owner_id, pc) VALUES
  ('e0000000-0000-4000-8000-000000000431', 'Mine', :p1, true),
  ('e0000000-0000-4000-8000-000000000432', 'Theirs', :p2, true);
INSERT INTO combat_sessions (id, name) VALUES (:s, 'Kampf');
INSERT INTO combatants (id, combat_session_id, person_id, name, initiative) VALUES
  (:mine, :s, 'e0000000-0000-4000-8000-000000000431', NULL, 0),
  (:theirs, :s, 'e0000000-0000-4000-8000-000000000432', NULL, 0),
  (:enemy, :s, NULL, 'Krakonier 1', 0);

SELECT test.login(:p1);
UPDATE combatants SET initiative = 15, active = true WHERE id = :mine;
SELECT test.eq((SELECT initiative FROM combatants WHERE id = :mine), 15, 'a player sets the initiative of their own character');
SELECT test.denied('UPDATE combatants SET initiative = 15 WHERE id = ''d0000000-0000-4000-8000-000000000432''',
  'a player cannot set another player''s initiative');
SELECT test.denied('UPDATE combatants SET initiative = 15 WHERE id = ''d0000000-0000-4000-8000-000000000433''',
  'a player cannot set an enemy''s initiative');
SELECT test.denied('UPDATE combatants SET person_id = ''e0000000-0000-4000-8000-000000000431'', name = NULL WHERE id = ''d0000000-0000-4000-8000-000000000433''',
  'a player cannot turn a combatant into their own character');

SELECT test.login(:gm);
UPDATE combatants SET initiative = 9 WHERE id IN (:theirs, :enemy);
SELECT test.eq((SELECT count(*) FROM combatants WHERE combat_session_id = :s AND initiative = 9), 2::BIGINT, 'a GM sets anyone''s initiative');

ROLLBACK;
