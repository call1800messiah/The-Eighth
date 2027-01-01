\set ON_ERROR_STOP 1
\set QUIET 1
\set gm '\'00000000-0000-4000-8000-00000000000a\''
\set p1 '\'00000000-0000-4000-8000-00000000000b\''
\set p2 '\'00000000-0000-4000-8000-00000000000c\''
\set claude '\'00000000-0000-4000-8000-00000000000d\''
\set shown '\'e4600000-0000-4000-8000-000000000001\''
\set hidden '\'e4600000-0000-4000-8000-000000000002\''
\echo '046 person pins'
BEGIN;

-- ── Fixture: a person shared with both players, a hidden one ──────────────
SELECT test.login(:gm);
INSERT INTO people (id, name) VALUES (:shown, 'Meral'), (:hidden, 'Verborgen');
INSERT INTO document_access (entity_type, entity_id, user_id) VALUES ('person', :shown, :p1), ('person', :shown, :p2);

-- ── A player pins a person they see ───────────────────────────────────────
SELECT test.login(:p1);
INSERT INTO person_pins (person_id) VALUES (:shown);
SELECT test.eq((SELECT user_id FROM person_pins), :p1::UUID, 'a player sees their own pin, owned by them by default');
SELECT test.eq(
  test.affected('UPDATE person_pins SET created_at = now()'),
  0, 'a pin cannot be changed, only added or removed');
SELECT test.eq(
  test.affected(format('INSERT INTO person_pins (person_id) VALUES (%L) ON CONFLICT (user_id, person_id) DO NOTHING', :shown)),
  0, 'pinning twice keeps one pin');
SELECT test.denied(
  format('INSERT INTO person_pins (user_id, person_id) VALUES (%L, %L)', :p2, :shown),
  'a player cannot pin for someone else');
SELECT test.denied(
  format('INSERT INTO person_pins (person_id) VALUES (%L)', :hidden),
  'a player cannot pin a person hidden from them');

-- Realtime sends a DELETE's primary key to every subscriber unchecked: the
-- key must not say who pinned whom.
RESET ROLE;
SELECT test.eq(
  (SELECT array_agg(a.attname::TEXT) FROM pg_index i
     JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = ANY (i.indkey)
   WHERE i.indrelid = 'person_pins'::regclass AND i.indisprimary),
  ARRAY['id'], 'the primary key is a surrogate id');

-- ── Pins are private ──────────────────────────────────────────────────────
SELECT test.login(:p2);
SELECT test.eq((SELECT count(*) FROM person_pins), 0::BIGINT, 'another player sees no pin');
SELECT test.eq(
  test.affected(format('DELETE FROM person_pins WHERE user_id = %L', :p1)),
  0, 'another player cannot remove it');
SELECT test.login(:gm);
SELECT test.eq((SELECT count(*) FROM person_pins), 0::BIGINT, 'a GM sees no one else''s pin');
SELECT test.eq(test.affected('DELETE FROM person_pins'), 0, 'a GM cannot remove it');

-- ── The assistant and anon ────────────────────────────────────────────────
SELECT test.login(:claude);
SELECT test.eq((SELECT count(*) FROM person_pins), 0::BIGINT, 'the assistant sees no pin');
SELECT test.denied(
  format('INSERT INTO person_pins (person_id) VALUES (%L)', :shown),
  'the assistant cannot pin');
SELECT test.login(NULL);
SELECT test.denied('SELECT * FROM person_pins', 'anon cannot read pins');

-- ── A person hidden again disappears from the pins ────────────────────────
SELECT test.login(:gm);
DELETE FROM document_access WHERE entity_id = :shown AND user_id = :p1;
SELECT test.login(:p1);
SELECT test.eq((SELECT count(*) FROM person_pins), 0::BIGINT, 'a pin on a person hidden again is gone');
SELECT test.login(:gm);
INSERT INTO document_access (entity_type, entity_id, user_id) VALUES ('person', :shown, :p1);
SELECT test.login(:p1);
SELECT test.eq((SELECT count(*) FROM person_pins), 1::BIGINT, 'and back when they are shown again');

-- ── Removing ──────────────────────────────────────────────────────────────
SELECT test.eq(
  test.affected(format('DELETE FROM person_pins WHERE person_id = %L', :shown)),
  1, 'a player removes their own pin');
INSERT INTO person_pins (person_id) VALUES (:shown);
SELECT test.login(:gm);
DELETE FROM people WHERE id = :shown;
RESET ROLE;
SELECT test.eq((SELECT count(*) FROM person_pins), 0::BIGINT, 'deleting the person removes its pins');

ROLLBACK;
