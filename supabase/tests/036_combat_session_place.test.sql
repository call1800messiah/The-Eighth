\set ON_ERROR_STOP 1
\set QUIET 1
\set gm '\'00000000-0000-4000-8000-00000000000a\''
\set p1 '\'00000000-0000-4000-8000-00000000000b\''
\set place '\'e3600000-0000-4000-8000-000000000001\''
\set session '\'e3600000-0000-4000-8000-000000000002\''
\echo '036 combat session place'
BEGIN;

SELECT test.login(:gm);
INSERT INTO places (id, name, type) VALUES (:place, 'Arena', 'building');
INSERT INTO combat_sessions (id, name) VALUES (:session, 'Kampf');

SELECT test.eq((SELECT place_id FROM combat_sessions WHERE id = :session), NULL::UUID, 'a fight has no place by default');

UPDATE combat_sessions SET place_id = :place WHERE id = :session;
SELECT test.eq((SELECT place_id FROM combat_sessions WHERE id = :session), :place::UUID, 'a GM sets the fight''s place');

SELECT test.login(:p1);
SELECT test.eq(
  test.affected(format('UPDATE combat_sessions SET place_id = NULL WHERE id = %L', :session)),
  0, 'a player cannot change the fight''s place');

SELECT test.login(:gm);
SELECT test.eq((SELECT place_id FROM combat_sessions WHERE id = :session), :place::UUID, 'the place is still set');

DELETE FROM places WHERE id = :place;
SELECT test.eq((SELECT place_id FROM combat_sessions WHERE id = :session), NULL::UUID, 'deleting the place clears it on the fight');

ROLLBACK;
