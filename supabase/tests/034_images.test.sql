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

-- ════════════════════════════════════════════════════════════════════════════
-- Legacy migration: old image columns and scenes become images and links.
-- Its own fixture; runs as the superuser, like the migration itself.
-- ════════════════════════════════════════════════════════════════════════════
\set lkatun '\'e3420000-0000-4000-8000-000000000001\''
\set lvillain '\'e3420000-0000-4000-8000-000000000002\''
\set ldocks '\'e3420000-0000-4000-8000-000000000003\''
\set lork '\'e3420000-0000-4000-8000-000000000004\''
\set lach '\'e3420000-0000-4000-8000-000000000005\''
\set lsession '\'e3420000-0000-4000-8000-000000000006\''
\set lmap '\'e3420000-0000-4000-8000-000000000007\''
\set lempty '\'e3420000-0000-4000-8000-000000000008\''
\set lnull '\'e3420000-0000-4000-8000-000000000009\''
\set lshared '\'e3420000-0000-4000-8000-00000000000a\''
\set s1 '\'e3420000-0000-4000-8000-000000000011\''
\set lach2 '\'e3420000-0000-4000-8000-00000000000b\''
\echo '034 images: legacy migration'
BEGIN;

INSERT INTO people (id, name, owner_id, image, banner) VALUES
  (:lkatun, 'Katun', :p1, 'people/k/a.png', 'banners/k/b.png'),
  (:lvillain, 'Schurke', :gm, NULL, NULL),
  (:lempty, 'Leer', :gm, '', ''),
  (:lnull, 'Nichts', :gm, NULL, NULL);
INSERT INTO places (id, name, type, image, owner_id) VALUES
  (:ldocks, 'Docks', 'building', 'places/d/docks.png', :gm),
  (:lshared, 'Katuns Haus', 'building', 'people/k/a.png', :gm);
INSERT INTO achievements (id, name, icon, unlocked, owner_id) VALUES
  (:lach, 'Erster Sieg', 'achievements/a/sieg.png', NOW(), :p1),
  (:lach2, 'Auch gesiegt', 'achievements/a/sieg.png', NOW(), :p2);
INSERT INTO enemies (id, name, image, owner_id) VALUES (:lork, 'Ork', 'enemies/o/ork.png', :gm);
INSERT INTO combat_sessions (id, name) VALUES (:lsession, 'Kampf am Tor');
INSERT INTO combat_maps (id, combat_session_id, image, image_width, image_height, grid_size, grid_offset_x)
  VALUES (:lmap, :lsession, 'maps/m/tor.png', 2000, 1400, 50, 7);
INSERT INTO scenes (id, image, caption, owner_id) VALUES (:s1, 'scenes/s1/hafen.png', 'Am Hafen', :p1);
INSERT INTO scene_people (scene_id, person_id) VALUES (:s1, :lkatun), (:s1, :lvillain);
INSERT INTO document_access (entity_type, entity_id, user_id) VALUES
  ('scene', :s1, :p2),
  ('person', :lkatun, :p2),
  ('place', :lshared, :p1),
  ('enemy', :lork, :p2);

SELECT migrate_legacy_images();

CREATE TEMP TABLE legacy_counts AS
  SELECT (SELECT count(*) FROM images) AS images,
         (SELECT count(*) FROM image_links) AS links,
         (SELECT count(*) FROM document_access) AS access,
         (SELECT count(*) FROM image_map_settings) AS settings;

SELECT migrate_legacy_images();

SELECT test.eq((SELECT row(images, links, access, settings)::TEXT FROM legacy_counts),
  (SELECT row((SELECT count(*) FROM images), (SELECT count(*) FROM image_links),
              (SELECT count(*) FROM document_access), (SELECT count(*) FROM image_map_settings))::TEXT),
  'running twice changes nothing');
SELECT test.eq((SELECT images FROM legacy_counts), 7::BIGINT,
  'one image per distinct path (scene, portrait, banner, place, icon, enemy, map)');

-- Scene: same id, owner and caption kept, tags as depicts, sharing renamed.
SELECT test.eq((SELECT kind::TEXT || '|' || owner_id || '|' || caption || '|' || storage_path FROM images WHERE id = :s1),
  'scene|' || :p1 || '|Am Hafen|scenes/s1/hafen.png', 'the scene keeps its id, owner and caption');
SELECT test.eq((SELECT count(*) FROM image_links WHERE image_id = :s1 AND role = 'depicts'), 2::BIGINT,
  'each scene person becomes a depicts link');
SELECT test.eq((SELECT count(*) FROM document_access WHERE entity_type = 'image' AND entity_id = :s1 AND user_id = :p2), 1::BIGINT,
  'the scene''s sharing becomes image sharing');
SELECT test.eq((SELECT count(*) FROM document_access WHERE entity_type = 'scene'), 0::BIGINT, 'no scene sharing is left');

-- Katun: portrait and banner, each shared like the person.
SELECT test.eq((SELECT i.kind FROM images i JOIN image_links l ON l.image_id = i.id
  WHERE l.entity_id = :lkatun AND l.role = 'portrait'), 'portrait'::image_kind, 'people.image becomes a portrait');
SELECT test.eq((SELECT i.kind FROM images i JOIN image_links l ON l.image_id = i.id
  WHERE l.entity_id = :lkatun AND l.role = 'banner'), 'banner'::image_kind, 'people.banner becomes a banner');
SELECT test.eq((SELECT i.owner_id FROM images i WHERE i.storage_path = 'banners/k/b.png'), :p1::UUID, 'the image belongs to the person''s owner');
SELECT test.eq((SELECT count(*) FROM image_links l
  JOIN document_access a ON a.entity_type = 'image' AND a.entity_id = l.image_id AND a.user_id = :p2
  WHERE l.entity_id = :lkatun AND l.role IN ('portrait', 'banner')), 2::BIGINT, 'both are shared with p2 like the person');

-- One path used twice: one image, two links, the access of both entities.
SELECT test.eq((SELECT count(*) FROM images WHERE storage_path = 'people/k/a.png'), 1::BIGINT, 'a shared path is one image');
SELECT test.eq((SELECT string_agg(l.entity_type || ':' || l.role, ',' ORDER BY l.entity_type)
  FROM image_links l JOIN images i ON i.id = l.image_id WHERE i.storage_path = 'people/k/a.png'),
  'person:portrait,place:cover', 'with a link for each use');
SELECT test.eq((SELECT count(*) FROM document_access a JOIN images i ON i.id = a.entity_id
  WHERE a.entity_type = 'image' AND i.storage_path = 'people/k/a.png'), 3::BIGINT,
  'shared with the users of both entities and the place''s owner (p2, p1, gm)');

-- Place and achievement.
SELECT test.eq((SELECT i.kind::TEXT || '|' || l.role FROM images i JOIN image_links l ON l.image_id = i.id
  WHERE l.entity_id = :ldocks), 'location|cover', 'places.image becomes a location cover');
SELECT test.eq((SELECT i.kind::TEXT || '|' || l.role || '|' || i.owner_id FROM images i JOIN image_links l ON l.image_id = i.id
  WHERE l.entity_id = :lach), 'icon|icon|' || :p1, 'achievements.icon becomes an icon');
SELECT test.eq((SELECT count(*) FROM document_access a JOIN images i ON i.id = a.entity_id
  WHERE a.entity_type = 'image' AND i.storage_path = 'achievements/a/sieg.png' AND a.user_id = :p2), 1::BIGINT,
  'the owner of a second entity on the same path still sees the image');
SELECT test.eq((SELECT count(*) FROM document_access a JOIN images i ON i.id = a.entity_id
  WHERE a.entity_type = 'image' AND i.storage_path = 'achievements/a/sieg.png'), 1::BIGINT,
  'the image owner gets no access row of their own');

-- Empty and missing paths produce nothing.
SELECT test.eq((SELECT count(*) FROM image_links WHERE entity_id IN (:lempty, :lnull)), 0::BIGINT, 'empty and NULL paths are skipped');
SELECT test.eq((SELECT count(*) FROM images WHERE storage_path = ''), 0::BIGINT, 'no image with an empty path');

-- Enemy: GM-only, so no access rows.
SELECT test.eq((SELECT i.kind::TEXT || '|' || l.role FROM images i JOIN image_links l ON l.image_id = i.id
  WHERE l.entity_id = :lork), 'portrait|cover', 'enemies.image becomes a portrait cover');
SELECT test.eq((SELECT count(*) FROM document_access a JOIN images i ON i.id = a.entity_id
  WHERE a.entity_type = 'image' AND i.storage_path = 'enemies/o/ork.png'), 0::BIGINT, 'enemy images are not shared');

-- Combat map: size, grid, image_id; owned by the GM; no access rows.
SELECT test.eq((SELECT i.kind::TEXT || '|' || i.width || 'x' || i.height || '|' || i.owner_id
  FROM images i JOIN combat_maps m ON m.image_id = i.id WHERE m.id = :lmap),
  'combat_map|2000x1400|' || :gm, 'the map image keeps its size and belongs to the GM');
SELECT test.eq((SELECT s.grid_size::TEXT || '|' || s.grid_offset_x || '|' || s.grid_enabled
  FROM image_map_settings s JOIN combat_maps m ON m.image_id = s.image_id WHERE m.id = :lmap),
  '50|7|true', 'its grid moves to image_map_settings');
SELECT test.eq((SELECT count(*) FROM image_links l JOIN combat_maps m ON m.image_id = l.image_id WHERE m.id = :lmap), 0::BIGINT,
  'a combat map gets no link');
SELECT test.eq((SELECT count(*) FROM document_access a JOIN combat_maps m ON m.image_id = a.entity_id
  WHERE a.entity_type = 'image' AND m.id = :lmap), 0::BIGINT, 'nor access rows');

-- Clients cannot run it.
SELECT test.login(:gm);
SELECT test.denied('SELECT migrate_legacy_images()', 'clients cannot run the migration');
ROLLBACK;

-- ════════════════════════════════════════════════════════════════════════════
-- Sharing follows the entity: set_entity_access and copy_entity_access_to_image.
-- ════════════════════════════════════════════════════════════════════════════
\set skatun '\'e3430000-0000-4000-8000-000000000001\''
\set sportrait '\'e3430000-0000-4000-8000-000000000002\''
\set sbanner '\'e3430000-0000-4000-8000-000000000003\''
\set sflow '\'e3430000-0000-4000-8000-000000000004\''
\set snew '\'e3430000-0000-4000-8000-000000000005\''
\set stheirs '\'e3430000-0000-4000-8000-000000000006\''
\echo '034 images: sharing follows the entity'
BEGIN;

SELECT test.login(:gm);
INSERT INTO people (id, name, owner_id) VALUES (:skatun, 'Katun', :p1);
INSERT INTO images (id, storage_path, kind) VALUES (:sbanner, 'images/' || :sbanner || '/b.png', 'banner');
INSERT INTO flows (id, title, date) VALUES (:sflow, 'Abend 1', NOW());
SELECT test.login(:p1);
INSERT INTO images (id, storage_path, kind) VALUES (:sportrait, 'images/' || :sportrait || '/k.png', 'portrait');
INSERT INTO image_links (image_id, entity_type, entity_id, role) VALUES (:sportrait, 'person', :skatun, 'portrait');
SELECT test.login(:gm);
INSERT INTO image_links (image_id, entity_type, entity_id, role) VALUES (:sbanner, 'person', :skatun, 'banner');

-- GM shares katun with p2: the portrait and banner follow.
SELECT test.eq((SELECT set_entity_access('person', :skatun, ARRAY[:p2::UUID])), ARRAY['person', 'image'],
  'returns the entity types it changed');
SELECT test.login(:p2);
SELECT test.eq((SELECT count(*) FROM people WHERE id = :skatun), 1::BIGINT, 'p2 sees katun');
SELECT test.eq((SELECT count(*) FROM images WHERE id IN (:sportrait, :sbanner)), 2::BIGINT, 'and his portrait and banner');

-- GM unshares him: the display images go too.
SELECT test.login(:gm);
SELECT set_entity_access('person', :skatun, ARRAY[]::UUID[]);
SELECT test.login(:p2);
SELECT test.eq((SELECT count(*) FROM people WHERE id = :skatun), 0::BIGINT, 'unshared: p2 does not see katun');
SELECT test.eq((SELECT count(*) FROM images WHERE id IN (:sportrait, :sbanner)), 0::BIGINT, 'nor his display images');

-- Shared again, then the portrait alone unshared.
SELECT test.login(:gm);
SELECT set_entity_access('person', :skatun, ARRAY[:p2::UUID]);
DELETE FROM document_access WHERE entity_type = 'image' AND entity_id = :sportrait AND user_id = :p2;
SELECT test.login(:p2);
SELECT test.eq((SELECT count(*) FROM people WHERE id = :skatun), 1::BIGINT, 'p2 still sees katun');
SELECT test.eq((SELECT count(*) FROM images WHERE id = :sportrait), 0::BIGINT, 'but not the unshared portrait');
SELECT test.login(:gm);
SELECT test.eq((SELECT set_entity_access('person', :skatun, ARRAY[:p2::UUID, :p1::UUID])), ARRAY['person', 'image'],
  'adding p1 changes the display images');
SELECT set_entity_access('person', :skatun, ARRAY[:p2::UUID, :p1::UUID]);
SELECT test.login(:p2);
SELECT test.eq((SELECT count(*) FROM images WHERE id = :sportrait), 0::BIGINT,
  'the unshared portrait stays hidden from a kept user through later saves');
SELECT test.login(:gm);
SELECT test.eq((SELECT count(*) FROM document_access WHERE entity_type = 'image' AND entity_id = :sportrait AND user_id = :p1), 1::BIGINT,
  'while the newly added user gets it');

-- p1 owns katun and the portrait, not the GM's banner: the banner is left alone.
SELECT test.login(:p1);
SELECT test.eq((SELECT set_entity_access('person', :skatun, ARRAY[]::UUID[])), ARRAY['person', 'image'],
  'owner unshares without error (their portrait loses p1)');
SELECT test.login(:p2);
SELECT test.eq((SELECT count(*) FROM people WHERE id = :skatun), 0::BIGINT, 'owner unshared katun');
SELECT test.eq((SELECT count(*) FROM images WHERE id = :sbanner), 1::BIGINT, 'the GM''s banner stays shared');
SELECT test.login(:p1);
SELECT set_entity_access('person', :skatun, ARRAY[:p2::UUID]);
SELECT test.login(:p2);
SELECT test.eq((SELECT count(*) FROM images WHERE id = :sportrait), 1::BIGINT, 'owner shares their own portrait along');

-- Types without display images still go through it.
SELECT test.login(:gm);
SELECT test.eq((SELECT set_entity_access('flow', :sflow, ARRAY[:p1::UUID, :p2::UUID])), ARRAY['flow'], 'a flow is shared');
SELECT test.eq((SELECT count(*) FROM document_access WHERE entity_type = 'flow' AND entity_id = :sflow), 2::BIGINT,
  'with both players');
SELECT set_entity_access('flow', :sflow, ARRAY[:p1::UUID]);
SELECT test.eq((SELECT string_agg(user_id::TEXT, ',') FROM document_access WHERE entity_type = 'flow' AND entity_id = :sflow),
  :p1, 'and replaced');

-- A non-owner cannot share through it.
SELECT test.login(:p2);
SELECT test.denied($$SELECT set_entity_access('flow', 'e3430000-0000-4000-8000-000000000004', ARRAY['00000000-0000-4000-8000-00000000000c'::UUID])$$,
  'p2 cannot share a flow they do not own');

-- copy_entity_access_to_image: a new display image gets the entity's rows.
SELECT test.login(:gm);
SELECT set_entity_access('person', :skatun, ARRAY[:p2::UUID, :gm::UUID]);
SELECT test.login(:p1);
INSERT INTO images (id, storage_path, kind) VALUES (:snew, 'images/' || :snew || '/n.png', 'portrait');
SELECT copy_entity_access_to_image('person', :skatun, :snew);
SELECT test.eq((SELECT string_agg(user_id::TEXT, ',' ORDER BY user_id) FROM document_access WHERE entity_type = 'image' AND entity_id = :snew),
  (SELECT string_agg(user_id::TEXT, ',' ORDER BY user_id) FROM document_access WHERE entity_type = 'person' AND entity_id = :skatun),
  'copies exactly the entity''s rows');
SELECT copy_entity_access_to_image('person', :skatun, :snew);
SELECT test.eq((SELECT count(*) FROM document_access WHERE entity_type = 'image' AND entity_id = :snew), 2::BIGINT, 'copying twice adds nothing');
SELECT test.login(:gm);
INSERT INTO images (id, storage_path, kind) VALUES (:stheirs, 'images/' || :stheirs || '/t.png', 'portrait');
SELECT test.login(:p1);
SELECT copy_entity_access_to_image('person', :skatun, :stheirs);
SELECT test.login(:gm);
SELECT test.eq((SELECT count(*) FROM document_access WHERE entity_type = 'image' AND entity_id = :stheirs), 0::BIGINT,
  'nothing is copied onto an image the caller may not share');

-- set_display_image: replaces atomically.
SELECT test.login(:p1);
INSERT INTO images (id, storage_path, kind) VALUES ('e3400000-0000-4000-8000-0000000000a1', 'images/e3400000-0000-4000-8000-0000000000a1/a.png', 'portrait');
SELECT set_display_image('person', :skatun, 'portrait', 'e3400000-0000-4000-8000-0000000000a1');
SELECT test.eq((SELECT image_id::TEXT FROM image_links WHERE entity_id = :skatun AND role = 'portrait'),
  'e3400000-0000-4000-8000-0000000000a1', 'set_display_image replaces the old portrait');
SELECT test.eq((SELECT count(*) FROM image_links WHERE entity_id = :skatun AND role = 'portrait'), 1::BIGINT, 'and leaves exactly one');
SELECT test.denied($$SELECT set_display_image('person', 'e3430000-0000-4000-8000-000000000001', 'portrait', 'e3430000-0000-4000-8000-000000000006')$$,
  'an image the caller cannot read is refused');
SELECT test.eq((SELECT image_id::TEXT FROM image_links WHERE entity_id = :skatun AND role = 'portrait'),
  'e3400000-0000-4000-8000-0000000000a1', 'a failed insert leaves the old portrait link in place');
DO $$
BEGIN
  PERFORM set_display_image('person', 'e3430000-0000-4000-8000-000000000001', 'depicts', 'e3400000-0000-4000-8000-0000000000a1');
  RAISE EXCEPTION 'FAIL a non-display role was accepted';
EXCEPTION WHEN raise_exception THEN
  IF SQLERRM NOT LIKE '%not a display role' THEN RAISE; END IF;
  RAISE NOTICE 'ok   a non-display role is rejected';
END $$;

-- A GM sets the portrait of a player's person: the player sees it.
SELECT test.login(:gm);
INSERT INTO images (id, storage_path, kind) VALUES ('e3400000-0000-4000-8000-0000000000a2', 'images/e3400000-0000-4000-8000-0000000000a2/g.png', 'portrait');
SELECT set_display_image('person', :skatun, 'portrait', 'e3400000-0000-4000-8000-0000000000a2');
SELECT test.login(:p1);
SELECT test.eq((SELECT count(*) FROM images WHERE id = 'e3400000-0000-4000-8000-0000000000a2'), 1::BIGINT,
  'the entity owner sees a display image a GM set');
SELECT test.eq((SELECT count(*) FROM entity_display_images WHERE entity_id = :skatun AND role = 'portrait'), 1::BIGINT,
  'and it is their person''s portrait');

-- Unsharing one entity keeps the image for a user who still sees it as the
-- display image of another.
SELECT test.login(:gm);
INSERT INTO people (id, name) VALUES ('e3430000-0000-4000-8000-000000000007', 'Zwilling');
SELECT set_entity_access('person', 'e3430000-0000-4000-8000-000000000007', ARRAY[:p2::UUID]);
SELECT set_display_image('person', 'e3430000-0000-4000-8000-000000000007', 'portrait', 'e3400000-0000-4000-8000-0000000000a2');
SELECT test.eq((SELECT count(*) FROM document_access WHERE entity_type = 'image' AND entity_id = 'e3400000-0000-4000-8000-0000000000a2' AND user_id = :p2), 1::BIGINT,
  'p2 gets the reused portrait');
SELECT set_entity_access('person', :skatun, ARRAY[]::UUID[]);
SELECT test.eq((SELECT count(*) FROM document_access WHERE entity_type = 'image' AND entity_id = 'e3400000-0000-4000-8000-0000000000a2' AND user_id = :p2), 1::BIGINT,
  'unsharing one person keeps the image p2 still sees on the other');
SELECT test.eq((SELECT count(*) FROM document_access WHERE entity_type = 'image' AND entity_id = 'e3400000-0000-4000-8000-0000000000a2' AND user_id = :p1), 1::BIGINT,
  'the owner of the unshared person keeps their own portrait');
SELECT set_entity_access('person', 'e3430000-0000-4000-8000-000000000007', ARRAY[]::UUID[]);
SELECT test.eq((SELECT count(*) FROM document_access WHERE entity_type = 'image' AND entity_id = 'e3400000-0000-4000-8000-0000000000a2' AND user_id = :p2), 0::BIGINT,
  'unsharing the last one revokes it');

-- image_usages: every use, hidden ones and fights included, for GM and owner.
INSERT INTO people (id, name) VALUES ('e3430000-0000-4000-8000-000000000008', 'Verborgen');
INSERT INTO combat_sessions (id, name) VALUES ('e3430000-0000-4000-8000-000000000009', 'Kampf');
INSERT INTO combat_maps (combat_session_id, image_id) VALUES ('e3430000-0000-4000-8000-000000000009', :snew);
INSERT INTO image_links (image_id, entity_type, entity_id, role) VALUES (:snew, 'person', 'e3430000-0000-4000-8000-000000000008', 'depicts');
SELECT test.login(:p1);
SELECT test.eq((SELECT count(*) FROM image_links WHERE image_id = :snew AND entity_id = 'e3430000-0000-4000-8000-000000000008'), 0::BIGINT,
  'the owner cannot see the tag to a hidden person');
SELECT test.eq((SELECT count(*) FROM image_usages(:snew) WHERE entity_id = 'e3430000-0000-4000-8000-000000000008'), 1::BIGINT,
  'image_usages still lists it for the owner');
SELECT test.eq((SELECT role FROM image_usages(:snew) WHERE entity_type = 'combat_session'), 'map',
  'and the fight that shows it as its map');
SELECT test.login(:p2);
SELECT test.eq((SELECT count(*) FROM image_usages(:snew)), 0::BIGINT, 'image_usages lists nothing for someone else');

-- Signed out: neither function runs.
SELECT test.login(NULL);
SELECT test.denied($$SELECT set_entity_access('flow', 'e3430000-0000-4000-8000-000000000004', ARRAY[]::UUID[])$$, 'anon cannot set access');
SELECT test.denied($$SELECT copy_entity_access_to_image('person', 'e3430000-0000-4000-8000-000000000001', 'e3430000-0000-4000-8000-000000000005')$$,
  'anon cannot copy access');
ROLLBACK;
