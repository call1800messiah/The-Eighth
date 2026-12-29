\set ON_ERROR_STOP 1
\set QUIET 1
\set gm '\'00000000-0000-4000-8000-00000000000a\''
\set p1 '\'00000000-0000-4000-8000-00000000000b\''
\set p2 '\'00000000-0000-4000-8000-00000000000c\''
\set claude '\'00000000-0000-4000-8000-00000000000d\''
\set shared '\'e0000000-0000-4000-8000-000000000441\''
\set variant '\'e0000000-0000-4000-8000-000000000442\''
\set hidden '\'e0000000-0000-4000-8000-000000000443\''
\set draft '\'e0000000-0000-4000-8000-000000000444\''
\set img '\'f0000000-0000-4000-8000-000000000441\''
\echo '044 revealed enemies'
BEGIN;

SELECT test.login(:gm);
INSERT INTO enemies (id, name, category, parent_id, stats, status) VALUES
  (:shared, 'Krakonier', 'Kulturschaffende', NULL, '{"lep": 35}', 'published'),
  (:variant, 'Krakonier (Veteran)', 'Kulturschaffende', :shared, '{"lep": 45}', 'published'),
  (:hidden, 'Riffhai', 'Tiere', NULL, '{"lep": 20}', 'published'),
  (:draft, 'Entwurf', NULL, NULL, '{}', 'draft');
INSERT INTO images (id, storage_path) VALUES (:img, 'images/x/cover.webp');
INSERT INTO image_links (image_id, entity_type, entity_id, role) VALUES (:img, 'enemy', :shared, 'cover');
SELECT set_entity_access('enemy', :shared, ARRAY[:p1]::UUID[]);
-- Shared by mistake or through the API: still nothing for players.
SELECT set_entity_access('enemy', :variant, ARRAY[:p1]::UUID[]);
SELECT set_entity_access('enemy', :draft, ARRAY[:p1]::UUID[]);

SELECT test.login(:p1);
SELECT test.eq((SELECT string_agg(name || '|' || category || '|' || image_path, ',') FROM revealed_enemies),
  'Krakonier|Kulturschaffende|images/x/cover.webp', 'a player sees the shared base type with its image, no variant and no draft');
SELECT test.eq((SELECT count(*) FROM enemies), 0::BIGINT, 'a player reads no row of enemies, so no stats and no variants');
SELECT test.eq(
  (SELECT string_agg(column_name, ',' ORDER BY ordinal_position) FROM information_schema.columns WHERE table_name = 'revealed_enemies'),
  'id,name,category,image_path', 'the view has no other columns');
SELECT test.eq(has_table_privilege('revealed_enemies', 'INSERT, UPDATE, DELETE'), false, 'a player cannot write through the view');
SELECT test.denied('SELECT set_entity_access(''enemy'', ''e0000000-0000-4000-8000-000000000443'', ARRAY[''00000000-0000-4000-8000-00000000000b'']::UUID[])',
  'a player cannot reveal a type');

SELECT test.login(:p2);
SELECT test.eq((SELECT count(*) FROM revealed_enemies), 0::BIGINT, 'a player it is not shared with sees nothing');
SELECT test.login(:claude);
SELECT test.eq((SELECT count(*) FROM revealed_enemies), 0::BIGINT, 'the assistant gets nothing here');
SELECT test.login(NULL);
SELECT test.denied('SELECT * FROM revealed_enemies', 'anon cannot read the view');

RESET ROLE;
SELECT test.login(:gm);
DELETE FROM document_access WHERE entity_type = 'image' AND entity_id = :img;
SELECT test.login(:p1);
SELECT test.eq((SELECT count(*) FROM revealed_enemies WHERE image_path IS NULL), 1::BIGINT, 'an image hidden on its own is left out');

SELECT test.login(:gm);
SELECT set_entity_access('enemy', :shared, '{}');
SELECT test.login(:p1);
SELECT test.eq((SELECT count(*) FROM revealed_enemies), 0::BIGINT, 'unsharing hides it again');

SELECT test.login(:gm);
DELETE FROM enemies WHERE id = :draft;
SELECT test.eq((SELECT count(*) FROM document_access WHERE entity_id = :draft), 0::BIGINT, 'deleting an enemy removes its sharing');

ROLLBACK;
