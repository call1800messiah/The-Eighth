\set ON_ERROR_STOP 1
\set QUIET 1
\set gm '\'00000000-0000-4000-8000-00000000000a\''
\set p1 '\'00000000-0000-4000-8000-00000000000b\''
\set katun '\'e3500000-0000-4000-8000-000000000001\''
\set villain '\'e3500000-0000-4000-8000-000000000002\''
\set velkaran '\'e3500000-0000-4000-8000-000000000003\''
\set docks '\'e3500000-0000-4000-8000-000000000004\''
\set pier '\'e3500000-0000-4000-8000-000000000005\''
\set main '\'e3500000-0000-4000-8000-000000000006\''
\set side '\'e3500000-0000-4000-8000-000000000007\''
\set a '\'e3500000-0000-4000-8000-000000000011\''
\set b '\'e3500000-0000-4000-8000-000000000012\''
\set c '\'e3500000-0000-4000-8000-000000000013\''
\set d '\'e3500000-0000-4000-8000-000000000014\''
\set e '\'e3500000-0000-4000-8000-000000000015\''
\set f '\'e3500000-0000-4000-8000-000000000016\''
\set portrait '\'e3500000-0000-4000-8000-000000000017\''
\set session '\'e3500000-0000-4000-8000-000000000021\''
\echo '035 image gallery'
BEGIN;

-- ── Fixture ───────────────────────────────────────────────────────────────
-- Velkaran > Docks > Pier, quest Main > Side. p1 owns Katun and sees the
-- places and the quests, not the villain.
SELECT test.login(:gm);
INSERT INTO people (id, name, owner_id) VALUES (:katun, 'Katun', :p1);
INSERT INTO people (id, name) VALUES (:villain, 'Schurke');
INSERT INTO places (id, name, type) VALUES (:velkaran, 'Velkaran', 'city');
INSERT INTO places (id, name, type, parent_id) VALUES (:docks, 'Docks', 'building', :velkaran);
INSERT INTO places (id, name, type, parent_id) VALUES (:pier, 'Pier', 'building', :docks);
INSERT INTO quests (id, name, type) VALUES (:main, 'Hauptquest', 'main');
INSERT INTO quests (id, name, type, parent_id) VALUES (:side, 'Nebenquest', 'side', :main);
INSERT INTO document_access (entity_type, entity_id, user_id) VALUES
  ('place', :velkaran, :p1), ('place', :docks, :p1), ('place', :pier, :p1),
  ('quest', :main, :p1), ('quest', :side, :p1);

-- a: scene of Katun at the docks        (shared with p1, oldest)
-- b: scene of Katun with the villain    (shared with p1)
-- c: portrait without any link          (hidden)
-- d: location of Velkaran, in-game day 100 (shared with p1)
-- e: scene of Katun                     (hidden)
-- f: scene of the side quest at the pier (shared with p1, in-game day 50, newest)
INSERT INTO images (id, storage_path, kind, in_game_day, in_game_precision, created_at) VALUES
  (:a, 'images/a.png', 'scene', NULL, NULL, '2026-01-01'),
  (:b, 'images/b.png', 'scene', NULL, NULL, '2026-01-02'),
  (:c, 'images/c.png', 'portrait', NULL, NULL, '2026-01-03'),
  (:d, 'images/d.png', 'location', 100, 'day', '2026-01-04'),
  (:e, 'images/e.png', 'scene', NULL, NULL, '2026-01-05'),
  (:f, 'images/f.png', 'scene', 50, 'day', '2026-01-06');
INSERT INTO image_links (image_id, entity_type, entity_id) VALUES
  (:a, 'person', :katun), (:a, 'place', :docks),
  (:b, 'person', :katun), (:b, 'person', :villain),
  (:d, 'place', :velkaran),
  (:e, 'person', :katun),
  (:f, 'quest', :side), (:f, 'place', :pier);
INSERT INTO document_access (entity_type, entity_id, user_id) VALUES
  ('image', :a, :p1), ('image', :b, :p1), ('image', :d, :p1), ('image', :f, :p1);

-- Ids of a search, in result order, as one comparable text.
CREATE FUNCTION pg_temp.ids(p_rows UUID[]) RETURNS TEXT LANGUAGE sql AS $$
  SELECT string_agg(right(x::TEXT, 2), ',' ORDER BY n) FROM unnest(p_rows) WITH ORDINALITY AS u(x, n)
$$;

-- ── GM ────────────────────────────────────────────────────────────────────
SELECT test.eq(pg_temp.ids(ARRAY(SELECT id FROM search_images())), '16,15,14,13,12,11',
  'without filters: every image, newest first');
SELECT test.eq(pg_temp.ids(ARRAY(SELECT id FROM search_images(p_kinds => '{portrait,location}'))), '14,13',
  'kinds: any of the given kinds');
SELECT test.eq(pg_temp.ids(ARRAY(SELECT id FROM search_images(
  p_tags => jsonb_build_array(jsonb_build_object('type', 'person', 'id', :katun))))), '15,12,11',
  'a tag');
SELECT test.eq(pg_temp.ids(ARRAY(SELECT id FROM search_images(
  p_tags => jsonb_build_array(jsonb_build_object('type', 'person', 'id', :katun),
                              jsonb_build_object('type', 'place', 'id', :docks))))), '11',
  'two tags combine with AND');
SELECT test.eq(pg_temp.ids(ARRAY(SELECT id FROM search_images(
  p_tags => jsonb_build_array(jsonb_build_object('type', 'place', 'id', :velkaran, 'children', true))))), '16,14,11',
  'a place with its children: the docks and the pier below it, any depth');
SELECT test.eq(pg_temp.ids(ARRAY(SELECT id FROM search_images(
  p_tags => jsonb_build_array(jsonb_build_object('type', 'place', 'id', :velkaran, 'children', false))))), '14',
  'a place without its children');
SELECT test.eq(pg_temp.ids(ARRAY(SELECT id FROM search_images(
  p_tags => jsonb_build_array(jsonb_build_object('type', 'quest', 'id', :main, 'children', true))))), '16',
  'a quest with its sub-quests');
SELECT test.eq(pg_temp.ids(ARRAY(SELECT id FROM search_images(p_untagged => true))), '13',
  'untagged: no link at all');
SELECT test.eq(pg_temp.ids(ARRAY(SELECT id FROM search_images(p_shared => false))), '15,13',
  'hidden: shared with no one');
SELECT test.eq(pg_temp.ids(ARRAY(SELECT id FROM search_images(p_shared => true))), '16,14,12,11',
  'visible: shared with someone');
SELECT test.eq(pg_temp.ids(ARRAY(SELECT id FROM search_images(p_sort => 'in_game'))), '14,16,15,13,12,11',
  'in-game order: latest date first, undated after by upload');
SELECT test.eq(pg_temp.ids(ARRAY(SELECT id FROM search_images(p_limit => 2, p_offset => 2))), '14,13',
  'paging: limit and offset over the same order');
SELECT test.eq((SELECT jsonb_array_length(links) FROM search_images() WHERE id = :b), 2,
  'the GM gets every link');
SELECT test.eq((SELECT shared FROM search_images() WHERE id = :e), false, 'shared tells hidden images apart');

-- Katun gets a portrait older than every image tagged with him.
INSERT INTO images (id, storage_path, kind, created_at) VALUES (:portrait, 'images/p.png', 'portrait', '2025-01-01');
INSERT INTO image_links (image_id, entity_type, entity_id, role) VALUES (:portrait, 'person', :katun, 'portrait');
SELECT test.eq(pg_temp.ids(ARRAY(SELECT id FROM search_images(
  p_tags => jsonb_build_array(jsonb_build_object('type', 'person', 'id', :katun)), p_limit => 2))), '15,12',
  'without display_first the old portrait is not among the newest');
SELECT test.eq(pg_temp.ids(ARRAY(SELECT id FROM search_images(
  p_tags => jsonb_build_array(jsonb_build_object('type', 'person', 'id', :katun)), p_limit => 2, p_display_first => true))), '17,15',
  'display_first puts the entity''s portrait first, however old');

-- A fight's map is readable by every signed-in user, so it counts as shared.
INSERT INTO combat_sessions (id, name) VALUES (:session, 'Kampf');
INSERT INTO combat_maps (combat_session_id, image_id) VALUES (:session, :e);
SELECT test.eq((SELECT shared FROM search_images() WHERE id = :e), true, 'a fight''s map is shared');
SELECT test.eq((SELECT count(*) FROM search_images(p_shared => false) WHERE id = :e), 0::BIGINT,
  'a fight''s map is not listed as hidden');
DELETE FROM combat_maps WHERE combat_session_id = :session;
DELETE FROM image_links WHERE image_id = :portrait;
DELETE FROM images WHERE id = :portrait;

-- ── Player ────────────────────────────────────────────────────────────────
SELECT test.login(:p1);
SELECT test.eq(pg_temp.ids(ARRAY(SELECT id FROM search_images())), '16,14,12,11',
  'p1 finds only images shared with them');
SELECT test.eq((SELECT count(*) FROM search_images(
  p_tags => jsonb_build_array(jsonb_build_object('type', 'person', 'id', :villain)))), 0::BIGINT,
  'a tag to an entity hidden from p1 matches nothing, though the image is shared');
SELECT test.eq((SELECT links FROM search_images() WHERE id = :b),
  jsonb_build_array(jsonb_build_object('entity_type', 'person', 'entity_id', :katun, 'role', 'depicts')),
  'links leave out the tag to the hidden villain');
SELECT test.eq(pg_temp.ids(ARRAY(SELECT id FROM search_images(
  p_tags => jsonb_build_array(jsonb_build_object('type', 'person', 'id', :katun))))), '12,11',
  'a visible tag finds only the shared images with it');
SELECT test.eq((SELECT count(*) FROM search_images(p_untagged => true)), 0::BIGINT,
  'the hidden untagged image is not found as untagged');

-- Hiding the pier from p1: the place filter no longer reaches it through Velkaran.
SELECT test.login(:gm);
DELETE FROM document_access WHERE entity_type = 'place' AND entity_id = :pier;
SELECT test.login(:p1);
SELECT test.eq(pg_temp.ids(ARRAY(SELECT id FROM search_images(
  p_tags => jsonb_build_array(jsonb_build_object('type', 'place', 'id', :velkaran, 'children', true))))), '14,11',
  'children hidden from p1 are not followed');

SELECT test.login(NULL);
SELECT test.denied($$SELECT * FROM search_images()$$, 'anon may not search');

ROLLBACK;
