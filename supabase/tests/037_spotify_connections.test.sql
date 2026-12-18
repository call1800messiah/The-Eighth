\set ON_ERROR_STOP 1
\set QUIET 1
\set gm '\'00000000-0000-4000-8000-00000000000a\''
\set p1 '\'00000000-0000-4000-8000-00000000000b\''
\set p2 '\'00000000-0000-4000-8000-00000000000c\''
\set claude '\'00000000-0000-4000-8000-00000000000d\''
\echo '037 spotify connections'
BEGIN;

SELECT test.login(:p1);
INSERT INTO spotify_connections (user_id, refresh_token) VALUES (:p1, 'token-p1');
SELECT test.eq((SELECT count(*) FROM spotify_connections), 1::BIGINT, 'a user sees their own connection');
SELECT test.eq((SELECT refresh_token FROM spotify_connections), 'token-p1', 'and its refresh token');

SELECT test.login(:p2);
SELECT test.eq((SELECT count(*) FROM spotify_connections), 0::BIGINT, 'another player sees no connection');
SELECT test.eq(
  test.affected(format('UPDATE spotify_connections SET refresh_token = %L WHERE user_id = %L', 'stolen', :p1)),
  0, 'another player cannot change it');
SELECT test.eq(
  test.affected(format('DELETE FROM spotify_connections WHERE user_id = %L', :p1)),
  0, 'another player cannot delete it');
SELECT test.denied(
  format('INSERT INTO spotify_connections (user_id, refresh_token) VALUES (%L, %L)', :gm, 'x'),
  'a player cannot store a connection for someone else');

SELECT test.login(:gm);
SELECT test.eq((SELECT count(*) FROM spotify_connections), 0::BIGINT, 'a GM sees no one else''s connection');
SELECT test.eq(
  test.affected(format('DELETE FROM spotify_connections WHERE user_id = %L', :p1)),
  0, 'a GM cannot delete it');

SELECT test.login(:claude);
SELECT test.eq((SELECT count(*) FROM spotify_connections), 0::BIGINT, 'the assistant sees no connection');
SELECT test.denied(
  format('INSERT INTO spotify_connections (user_id, refresh_token) VALUES (%L, %L)', :claude, 'x'),
  'the assistant cannot store a connection, not even its own');

SELECT test.login(NULL);
SELECT test.denied('SELECT * FROM spotify_connections', 'anon cannot read connections');

SELECT test.login(:p1);
SELECT test.eq(
  test.affected(format('UPDATE spotify_connections SET refresh_token = %L, updated_at = now() WHERE user_id = %L', 'token-p1b', :p1)),
  1, 'a user replaces their own refresh token');
SELECT test.eq(
  test.affected(format('DELETE FROM spotify_connections WHERE user_id = %L', :p1)),
  1, 'a user deletes their own connection');

ROLLBACK;
