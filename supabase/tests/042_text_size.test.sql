\set ON_ERROR_STOP 1
\set QUIET 1
\set gm '\'00000000-0000-4000-8000-00000000000a\''
\set p1 '\'00000000-0000-4000-8000-00000000000b\''
\set p2 '\'00000000-0000-4000-8000-00000000000c\''
\echo '042 text size'
BEGIN;

SELECT test.eq((SELECT count(*) FROM users WHERE text_size = 18), 4::BIGINT, 'everyone starts at 18 px');

SELECT test.login(:p1);
SELECT test.eq(test.affected('UPDATE users SET text_size = 16 WHERE id = ''00000000-0000-4000-8000-00000000000b'''), 1,
  'a user changes their own text size');
SELECT test.eq(test.affected('UPDATE users SET text_size = 16 WHERE id = ''00000000-0000-4000-8000-00000000000c'''), 0,
  'a user cannot change another user''s text size');

SELECT test.login(:gm);
SELECT test.eq(test.affected('UPDATE users SET text_size = 16 WHERE id = ''00000000-0000-4000-8000-00000000000c'''), 0,
  'nor can a GM');
SELECT test.eq((SELECT text_size FROM users WHERE id = :p1), 16::SMALLINT, 'the own change is stored');
SELECT test.eq((SELECT text_size FROM users WHERE id = :p2), 18::SMALLINT, 'the other user keeps theirs');

SELECT test.login(:p1);
DO $$
BEGIN
  UPDATE users SET text_size = 40 WHERE id = auth.uid();
  RAISE EXCEPTION 'FAIL only 16 and 18 are allowed';
EXCEPTION WHEN check_violation THEN
  RAISE NOTICE 'ok   only 16 and 18 are allowed';
END;
$$;

ROLLBACK;
