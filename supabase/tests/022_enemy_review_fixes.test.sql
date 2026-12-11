\set ON_ERROR_STOP 1
\set QUIET 1
\set gm '\'00000000-0000-4000-8000-00000000000a\''
\set p1 '\'00000000-0000-4000-8000-00000000000b\''
\set claude '\'00000000-0000-4000-8000-00000000000d\''
\set base '\'e2000000-0000-4000-8000-000000000001\''
\set variant '\'e2000000-0000-4000-8000-000000000002\''
\set npc '\'e2000000-0000-4000-8000-000000000003\''
\set target '\'e2000000-0000-4000-8000-000000000004\''
\echo '022 enemy review fixes'
BEGIN;

-- ── Mentions in people.combat_stats ───────────────────────────────────────
SELECT test.login(:gm);
INSERT INTO people (id, name, owner_id) VALUES (:target, 'Ziel', :gm);
INSERT INTO people (id, name, combat_stats, owner_id) VALUES
  (:npc, 'Uul', '{"special": "Hasst [Ziel](mention:person/e2000000-0000-4000-8000-000000000004)."}', :gm);
SELECT test.eq((SELECT count(*) FROM mentions WHERE source_type = 'person' AND source_id = :npc AND entity_id = :target),
  1::BIGINT, 'a mention in combat_stats is a backlink');
UPDATE people SET combat_stats = '{"special": "Hasst niemanden."}' WHERE id = :npc;
SELECT test.eq((SELECT count(*) FROM mentions WHERE source_type = 'person' AND source_id = :npc),
  0::BIGINT, 'removing it removes the backlink');
UPDATE people SET combat_stats = '{"special": "[Ziel](mention:person/e2000000-0000-4000-8000-000000000004)"}' WHERE id = :npc;
SELECT test.login(:p1);
SELECT test.eq((SELECT count(*) FROM mentions WHERE source_type = 'person' AND source_id = :npc),
  (SELECT count(*) FROM people WHERE id = :npc), 'players see the backlink exactly when they see the person');
SELECT test.login(:gm);
DELETE FROM people WHERE id = :npc;
SELECT test.eq((SELECT count(*) FROM mentions WHERE source_type = 'person' AND source_id = :npc),
  0::BIGINT, 'deleting the person removes its backlinks');

-- ── Variants of draft bases ───────────────────────────────────────────────
SELECT test.login(:claude);
INSERT INTO enemies (id, name, status, owner_id) VALUES (:base, 'Gruftassel', 'draft', :claude);
INSERT INTO enemies (id, name, parent_id, status, owner_id) VALUES (:variant, 'Gruftassel-Königin', :base, 'draft', :claude);

SELECT test.login(:gm);
DO $$ BEGIN
  PERFORM publish_draft('enemy', 'e2000000-0000-4000-8000-000000000002');
  RAISE EXCEPTION 'FAIL variant published before its base';
EXCEPTION WHEN check_violation THEN RAISE NOTICE 'ok   a variant is not published before its draft base';
END $$;
DO $$ BEGIN
  INSERT INTO enemies (name, parent_id) VALUES ('Gruftassel-Larve', 'e2000000-0000-4000-8000-000000000001');
  RAISE EXCEPTION 'FAIL published variant of a draft base';
EXCEPTION WHEN check_violation THEN RAISE NOTICE 'ok   no published variant of a draft base';
END $$;

SELECT discard_draft('enemy', :base);
SELECT test.eq((SELECT count(*) FROM enemies WHERE id IN (:base, :variant)), 0::BIGINT,
  'discarding a draft base discards its draft variants');

SELECT test.login(:claude);
INSERT INTO enemies (id, name, status, owner_id) VALUES (:base, 'Gruftassel', 'draft', :claude);
INSERT INTO enemies (id, name, parent_id, status, owner_id) VALUES (:variant, 'Gruftassel-Königin', :base, 'draft', :claude);
SELECT test.login(:gm);
SELECT publish_draft('enemy', :base);
SELECT publish_draft('enemy', :variant);
SELECT test.eq((SELECT count(*) FROM enemies WHERE id IN (:base, :variant) AND status = 'published'), 2::BIGINT,
  'base first, then the variant publishes');
ROLLBACK;
