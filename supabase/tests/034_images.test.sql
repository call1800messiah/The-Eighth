\set ON_ERROR_STOP 1
\set QUIET 1
\set gm '\'00000000-0000-4000-8000-00000000000a\''
\set p1 '\'00000000-0000-4000-8000-00000000000b\''
\set p2 '\'00000000-0000-4000-8000-00000000000c\''
\set claude '\'00000000-0000-4000-8000-00000000000d\''
\set katun '\'e3400000-0000-4000-8000-000000000001\''
\set villain '\'e3400000-0000-4000-8000-000000000002\''
\set docks '\'e3400000-0000-4000-8000-000000000003\''
\set nara '\'e3400000-0000-4000-8000-000000000004\''
\set ork '\'e3400000-0000-4000-8000-000000000005\''
\set session '\'e3400000-0000-4000-8000-000000000006\''
\set scene1 '\'e3400000-0000-4000-8000-000000000011\''
\set p1img '\'e3400000-0000-4000-8000-000000000012\''
\set scene2 '\'e3400000-0000-4000-8000-000000000013\''
\set mapimg '\'e3400000-0000-4000-8000-000000000014\''
\echo '034 images'
BEGIN;

-- The tenant bucket (026 provisions it when the tenant is seeded).
INSERT INTO rules_config (tenant, edition, addable_rule_types) VALUES ('the-eighth', 4, '{}');
INSERT INTO combat_sessions (id, name) VALUES (:session, 'Kampf am Hafen');

-- ── Fixture ───────────────────────────────────────────────────────────────
SELECT test.login(:gm);
INSERT INTO people (id, name, owner_id) VALUES (:katun, 'Katun', :p1);
INSERT INTO people (id, name) VALUES (:villain, 'Schurke'), (:nara, 'Nara');
INSERT INTO places (id, name, type) VALUES (:docks, 'Docks', 'building');
INSERT INTO enemies (id, name) VALUES (:ork, 'Ork');
INSERT INTO document_access (entity_type, entity_id, user_id) VALUES
  ('place', :docks, :p1),
  ('person', :nara, :p2);
INSERT INTO images (id, storage_path, kind, caption) VALUES
  (:scene1, 'images/' || :scene1 || '/hafen.png', 'scene', 'Am Hafen mit [Nara](mention:person/' || :nara || ')'),
  (:scene2, 'images/' || :scene2 || '/markt.png', 'scene', NULL);

SELECT test.login(:p1);
INSERT INTO images (id, storage_path, kind) VALUES (:p1img, 'images/' || :p1img || '/katun.png', 'portrait');
SELECT test.eq((SELECT count(*) FROM images WHERE id = :p1img), 1::BIGINT, 'p1 sees their own image');
SELECT test.eq((SELECT count(*) FROM images WHERE id = :scene1), 0::BIGINT, 'p1 does not see an unshared image');
SELECT test.denied($$INSERT INTO image_links (image_id, entity_type, entity_id, role)
  VALUES ('e3400000-0000-4000-8000-000000000011', 'person', 'e3400000-0000-4000-8000-000000000001', 'portrait')$$,
  'cannot link an image they cannot read');

-- An owner shares their own image (is_entity_owner's image case).
SELECT test.login(:p2);
SELECT test.eq((SELECT count(*) FROM images WHERE id = :p1img), 0::BIGINT, 'p2 does not see p1''s unshared image');
SELECT test.login(:p1);
INSERT INTO document_access (entity_type, entity_id, user_id) VALUES ('image', :p1img, :p2);
SELECT test.login(:p2);
SELECT test.eq((SELECT count(*) FROM images WHERE id = :p1img), 1::BIGINT, 'an owner shares their image');

-- ── Sharing an image ──────────────────────────────────────────────────────
SELECT test.login(:gm);
INSERT INTO document_access (entity_type, entity_id, user_id) VALUES ('image', :scene1, :p1);

SELECT test.login(:p1);
SELECT test.eq((SELECT count(*) FROM images WHERE id = :scene1), 1::BIGINT, 'a shared image is visible');
SELECT test.eq((SELECT count(*) FROM mentions WHERE source_type = 'image' AND source_id = :scene1), 1::BIGINT,
  'a caption mention is visible with its image');
SELECT test.login(:p2);
SELECT test.eq((SELECT count(*) FROM images WHERE id = :scene1), 0::BIGINT, 'sharing with p1 shows nothing to p2');
SELECT test.eq((SELECT count(*) FROM mentions WHERE source_type = 'image' AND source_id = :scene1), 0::BIGINT,
  'a caption mention stays hidden with its image');

-- ── No link grants access ─────────────────────────────────────────────────
SELECT test.login(:gm);
INSERT INTO image_links (image_id, entity_type, entity_id, role) VALUES (:scene1, 'person', :nara, 'portrait');
SELECT test.login(:p2);
SELECT test.eq((SELECT count(*) FROM people WHERE id = :nara), 1::BIGINT, 'p2 sees nara');
SELECT test.eq((SELECT count(*) FROM images WHERE id = :scene1), 0::BIGINT, 'portrait link grants nothing');
SELECT test.eq((SELECT count(*) FROM image_links WHERE entity_id = :nara), 0::BIGINT, 'nor shows the link');

-- ── Links to hidden entities are hidden ───────────────────────────────────
SELECT test.login(:gm);
INSERT INTO image_links (image_id, entity_type, entity_id) VALUES (:scene1, 'person', :villain);
INSERT INTO image_links (image_id, entity_type, entity_id, role) VALUES (:scene1, 'enemy', :ork, 'cover');
SELECT test.eq((SELECT count(*) FROM image_links WHERE image_id = :scene1 AND entity_id = :villain), 1::BIGINT, 'GM sees the depicts link');
SELECT test.eq((SELECT count(*) FROM image_links WHERE entity_type = 'enemy'), 1::BIGINT, 'GM sees the enemy link');
SELECT test.eq((SELECT role FROM image_links WHERE image_id = :scene1 AND entity_id = :villain), 'depicts'::image_link_role, 'role defaults to depicts');

SELECT test.login(:p1);
SELECT test.eq((SELECT count(*) FROM image_links WHERE image_id = :scene1 AND entity_id = :villain), 0::BIGINT, 'a link to a hidden person is hidden');
SELECT test.eq((SELECT count(*) FROM image_links WHERE entity_type = 'enemy'), 0::BIGINT, 'enemy links are GM-only');

-- ── Uniqueness and existence ──────────────────────────────────────────────
SELECT test.login(:gm);
DO $$ BEGIN
  INSERT INTO image_links (image_id, entity_type, entity_id, role)
  VALUES ('e3400000-0000-4000-8000-000000000013', 'person', 'e3400000-0000-4000-8000-000000000004', 'portrait');
  RAISE EXCEPTION 'FAIL second portrait was allowed';
EXCEPTION WHEN unique_violation THEN RAISE NOTICE 'ok   one portrait per person';
END $$;
INSERT INTO image_links (image_id, entity_type, entity_id) VALUES (:scene2, 'person', :villain);
SELECT test.eq((SELECT count(*) FROM image_links WHERE entity_id = :villain AND role = 'depicts'), 2::BIGINT, 'several depicts links are fine');
DO $$ BEGIN
  INSERT INTO image_links (image_id, entity_type, entity_id)
  VALUES ('e3400000-0000-4000-8000-000000000011', 'place', 'e3400000-0000-4000-8000-0000000000ff');
  RAISE EXCEPTION 'FAIL link to a missing entity was allowed';
EXCEPTION WHEN foreign_key_violation THEN RAISE NOTICE 'ok   a link needs its entity';
END $$;

-- ── Who may set a display image ───────────────────────────────────────────
SELECT test.login(:p1);
INSERT INTO image_links (image_id, entity_type, entity_id, role) VALUES (:p1img, 'person', :katun, 'portrait');
SELECT test.eq((SELECT count(*) FROM image_links WHERE entity_id = :katun AND role = 'portrait'), 1::BIGINT, 'owner sets the portrait of their person');
SELECT test.denied($$INSERT INTO image_links (image_id, entity_type, entity_id, role)
  VALUES ('e3400000-0000-4000-8000-000000000012', 'person', 'e3400000-0000-4000-8000-000000000002', 'portrait')$$,
  'not the portrait of a person they cannot see');
SELECT test.denied($$INSERT INTO image_links (image_id, entity_type, entity_id, role)
  VALUES ('e3400000-0000-4000-8000-000000000012', 'place', 'e3400000-0000-4000-8000-000000000003', 'cover')$$,
  'not the cover of a place they only see');
SELECT test.denied($$INSERT INTO image_links (image_id, entity_type, entity_id)
  VALUES ('e3400000-0000-4000-8000-000000000011', 'place', 'e3400000-0000-4000-8000-000000000003')$$,
  'not a depicts tag on an image they do not own');
INSERT INTO image_links (image_id, entity_type, entity_id) VALUES (:p1img, 'place', :docks);
SELECT test.eq((SELECT count(*) FROM image_links WHERE image_id = :p1img AND entity_id = :docks), 1::BIGINT, 'image owner tags a visible place');

-- ── Display images view ───────────────────────────────────────────────────
SELECT test.login(:gm);
INSERT INTO image_links (image_id, entity_type, entity_id, role) VALUES (:scene1, 'person', :villain, 'portrait');
SELECT test.login(:p1);
SELECT test.eq((SELECT image_id FROM entity_display_images WHERE entity_id = :katun AND role = 'portrait'), :p1img::UUID, 'view shows katun''s portrait');
SELECT test.eq((SELECT count(*) FROM entity_display_images WHERE entity_id = :villain), 0::BIGINT, 'view hides the villain''s portrait');
SELECT test.eq((SELECT count(*) FROM entity_display_images WHERE image_id = :p1img), 1::BIGINT, 'view leaves out depicts links');

-- ── Storage ───────────────────────────────────────────────────────────────
INSERT INTO storage.objects (bucket_id, name) VALUES ('the-eighth', 'images/' || :p1img || '/a.png');
SELECT test.denied($$INSERT INTO storage.objects (bucket_id, name) VALUES ('the-eighth', 'images/e3400000-0000-4000-8000-000000000011/a.png')$$,
  'p1 cannot upload into someone else''s image folder');
SELECT test.login(:gm);
INSERT INTO storage.objects (bucket_id, name) VALUES ('the-eighth', 'images/' || :scene1 || '/a.png');
SELECT test.eq((SELECT count(*) FROM storage.objects WHERE name LIKE 'images/%'), 2::BIGINT, 'owner and GM upload image files');
SELECT test.login(:p2);
SELECT test.eq(test.affected($$DELETE FROM storage.objects WHERE name LIKE 'images/%'$$), 0, 'others cannot remove image files');

-- ── Deleting an entity removes its links, keeps the image ─────────────────
SELECT test.login(:p1);
DELETE FROM people WHERE id = :katun;
SELECT test.eq((SELECT count(*) FROM images WHERE id = :p1img), 1::BIGINT, 'the image stays');
SELECT test.login(:gm);
SELECT test.eq((SELECT count(*) FROM image_links WHERE entity_id = :katun), 0::BIGINT, 'its links go with the person');

-- ── Combat maps are readable by everyone ──────────────────────────────────
INSERT INTO images (id, storage_path, kind, width, height) VALUES (:mapimg, 'images/' || :mapimg || '/karte.png', 'combat_map', 2000, 1400);
INSERT INTO image_map_settings (image_id, grid_size) VALUES (:mapimg, 50);
INSERT INTO combat_maps (combat_session_id, image_id) VALUES (:session, :mapimg);
SELECT test.login(:p2);
SELECT test.eq((SELECT count(*) FROM images WHERE id = :mapimg), 1::BIGINT, 'a fight''s map is visible');
SELECT test.eq((SELECT grid_size FROM image_map_settings WHERE image_id = :mapimg), 50::REAL, 'so is its grid');
SELECT test.eq(test.affected($$UPDATE image_map_settings SET grid_enabled = false$$), 0, 'players cannot change the grid');

-- ── Claude reads, writes nothing ──────────────────────────────────────────
SELECT test.login(:claude);
SELECT test.eq((SELECT count(*) FROM images), 4::BIGINT, 'assistant reads every image');
SELECT test.eq((SELECT count(*) FROM image_links WHERE image_id = :scene1), 4::BIGINT, 'assistant reads every link');
SELECT test.eq((SELECT count(*) FROM image_map_settings), 1::BIGINT, 'assistant reads map settings');
SELECT test.denied($$INSERT INTO images (storage_path, kind) VALUES ('images/x/y.png', 'other')$$, 'assistant cannot add images');
SELECT test.eq(test.affected($$UPDATE images SET caption = 'x'$$), 0, 'assistant cannot change images');

-- ── Signed out: nothing ───────────────────────────────────────────────────
SELECT test.login(NULL);
SELECT test.eq((SELECT count(*) FROM images), 0::BIGINT, 'anon sees no images');
SELECT test.eq((SELECT count(*) FROM image_links), 0::BIGINT, 'anon sees no links');
SELECT test.denied('SELECT count(*) FROM entity_display_images', 'anon cannot read display images');
ROLLBACK;
