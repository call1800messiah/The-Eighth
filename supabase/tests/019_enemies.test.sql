\set ON_ERROR_STOP 1
\set QUIET 1
\set gm '\'00000000-0000-4000-8000-00000000000a\''
\set p1 '\'00000000-0000-4000-8000-00000000000b\''
\set claude '\'00000000-0000-4000-8000-00000000000d\''
\set krieger '\'e0000000-0000-4000-8000-000000000001\''
\set schamane '\'e0000000-0000-4000-8000-000000000002\''
\set draft '\'e0000000-0000-4000-8000-000000000003\''
\set note '\'e0000000-0000-4000-8000-0000000000a1\''
\echo '019 enemies'
BEGIN;
INSERT INTO storage.buckets (id, name, public) VALUES ('the-eighth', 'the-eighth', true) ON CONFLICT DO NOTHING;

-- ── The schema lives with the game system ─────────────────────────────────
INSERT INTO rules_config (tenant, edition, addable_rule_types) VALUES ('the-eighth', 4, '{}')
  ON CONFLICT (tenant) DO NOTHING;
UPDATE rules_config SET enemy_schema = '{"fields": [{"key": "lep", "type": "number"}]}' WHERE tenant = 'the-eighth';

SELECT test.login(:p1);
SELECT test.eq((SELECT enemy_schema->'fields'->0->>'key' FROM rules_config WHERE tenant = 'the-eighth'), 'lep', 'players read the schema (it holds no enemy)');
SELECT test.eq(test.affected($$UPDATE rules_config SET enemy_schema = NULL$$), 0, 'players cannot change the schema');

-- ── GM builds a base and a variant ────────────────────────────────────────
SELECT test.login(:gm);
INSERT INTO enemies (id, name, category, stats, owner_id) VALUES
  (:krieger, 'Mholuren-Krieger', 'Fußvolk', '{"lep": 30, "attacks": [{"id": "biss", "at": 12, "tp": "1W6+2"}]}', :gm);
INSERT INTO enemies (id, name, parent_id, stats, owner_id) VALUES
  (:schamane, 'Mholuren-Schamane', :krieger, '{"asp": 25}', :gm);
SELECT test.eq((SELECT count(*) FROM enemies), 2::BIGINT, 'GM sees enemies');

DO $$ BEGIN
  INSERT INTO enemies (name, parent_id) VALUES ('Oberschamane', 'e0000000-0000-4000-8000-000000000002');
  RAISE EXCEPTION 'FAIL variant of a variant was allowed';
EXCEPTION WHEN check_violation THEN RAISE NOTICE 'ok   a variant cannot have variants';
END $$;
DO $$ BEGIN
  UPDATE enemies SET parent_id = 'e0000000-0000-4000-8000-000000000002' WHERE id = 'e0000000-0000-4000-8000-000000000001';
  RAISE EXCEPTION 'FAIL base with variants became a variant';
EXCEPTION WHEN check_violation THEN RAISE NOTICE 'ok   an enemy with variants cannot become a variant';
END $$;
DO $$ BEGIN
  UPDATE enemies SET parent_id = id WHERE id = 'e0000000-0000-4000-8000-000000000002';
  RAISE EXCEPTION 'FAIL enemy became its own variant';
EXCEPTION WHEN check_violation THEN RAISE NOTICE 'ok   not its own variant';
END $$;
DO $$ BEGIN
  DELETE FROM enemies WHERE id = 'e0000000-0000-4000-8000-000000000001';
  RAISE EXCEPTION 'FAIL base deleted under its variants';
EXCEPTION WHEN foreign_key_violation THEN RAISE NOTICE 'ok   a base with variants is not deleted silently';
END $$;
DO $$ BEGIN
  INSERT INTO enemies (name, stats) VALUES ('Liste', '[]');
  RAISE EXCEPTION 'FAIL stats as a list was allowed';
EXCEPTION WHEN check_violation THEN RAISE NOTICE 'ok   stats is an object';
END $$;

UPDATE enemies SET modified_at = '2000-01-01', name = 'Mholuren-Krieger' WHERE id = :krieger;
SELECT test.eq((SELECT modified_at > '2000-01-02' FROM enemies WHERE id = :krieger), true, 'modified_at follows writes');

INSERT INTO storage.objects (bucket_id, name) VALUES ('the-eighth', 'enemies/' || :krieger || '/krieger-abc.webp');
SELECT test.denied($$INSERT INTO storage.objects (bucket_id, name) VALUES ('the-eighth', 'enemies/e0000000-0000-4000-8000-0000000000ff/x.webp')$$, 'no files for an enemy that does not exist');

-- ── Players see nothing ───────────────────────────────────────────────────
SELECT test.login(:p1);
SELECT test.denied($$INSERT INTO storage.objects (bucket_id, name) VALUES ('the-eighth', 'enemies/e0000000-0000-4000-8000-000000000001/y.webp')$$, 'players cannot upload enemy images');
SELECT test.eq(test.affected($$DELETE FROM storage.objects WHERE name LIKE 'enemies/%'$$), 0, 'players cannot delete enemy images');
SELECT test.eq((SELECT count(*) FROM enemies), 0::BIGINT, 'players cannot read enemies');
SELECT test.denied($$INSERT INTO enemies (name, owner_id) VALUES ('Spion', '00000000-0000-4000-8000-00000000000b')$$, 'players cannot create enemies');
SELECT test.eq(test.affected($$UPDATE enemies SET name = 'x'$$), 0, 'players cannot change enemies');
SELECT test.eq(test.affected($$DELETE FROM enemies$$), 0, 'players cannot delete enemies');

-- ── Mentions: players get the label, never the enemy ──────────────────────
INSERT INTO notes (id, content, owner_id) VALUES
  (:note, 'Achtung: [Krieger](mention:enemy/e0000000-0000-4000-8000-000000000001)', :p1);
SELECT test.eq((SELECT entity_type FROM mentions WHERE source_id = :note), 'enemy', 'an enemy mention is recorded');
SELECT test.eq(
  (SELECT count(*) FROM mention_targets_exist('[{"entity_type": "enemy", "entity_id": "e0000000-0000-4000-8000-000000000001"}]')),
  1::BIGINT, 'a hidden enemy is told apart from a deleted one');

SELECT test.login(:gm);
UPDATE enemies SET stats = stats || '{"special": "Zieht [Spieler 1](mention:note/e0000000-0000-4000-8000-0000000000a1) unter Wasser."}'
  WHERE id = :krieger;
SELECT test.eq((SELECT field FROM mentions WHERE source_type = 'enemy' AND source_id = :krieger), 'stats', 'stats Markdown mentions are recorded');

SELECT test.login(:p1);
SELECT test.eq((SELECT count(*) FROM mentions WHERE source_type = 'enemy'), 0::BIGINT, 'players do not see backlinks from enemies');

-- ── Claude drafts enemies ─────────────────────────────────────────────────
SELECT test.login(:claude);
SELECT test.eq((SELECT count(*) FROM enemies), 2::BIGINT, 'assistant reads enemies');
SELECT test.denied($$INSERT INTO enemies (name, status, owner_id) VALUES ('Ork', 'published', '00000000-0000-4000-8000-00000000000d')$$, 'assistant cannot publish');
SELECT test.denied($$INSERT INTO enemies (name, status, owner_id) VALUES ('Ork', 'draft', '00000000-0000-4000-8000-00000000000a')$$, 'assistant cannot write as someone else');
INSERT INTO enemies (id, name, parent_id, status, stats, owner_id)
  VALUES (:draft, 'Mholuren-Späher', :krieger, 'draft', '{"lep": 20}', :claude);
UPDATE enemies SET stats = '{"lep": 22}' WHERE id = :draft;
SELECT test.eq(test.affected($$UPDATE enemies SET name = 'x' WHERE id = 'e0000000-0000-4000-8000-000000000001'$$), 0, 'assistant cannot change published enemies');
SELECT test.denied($$UPDATE enemies SET status = 'published' WHERE id = 'e0000000-0000-4000-8000-000000000003'$$, 'assistant cannot publish its draft');
SELECT test.eq((SELECT assistant_column_values('enemies')->'category'->0->>'value'), 'Fußvolk', 'assistant sees the categories in use');
SELECT test.eq((SELECT count(*) FROM jsonb_array_elements(assistant_schema()) e WHERE e->>'name' = 'enemies'), 1::BIGINT, 'describe lists enemies');

SELECT test.login(:p1);
SELECT test.denied($$SELECT publish_draft('enemy', 'e0000000-0000-4000-8000-000000000003')$$, 'players cannot publish');

SELECT test.login(:gm);
SELECT publish_draft('enemy', :draft);
SELECT test.eq((SELECT status::TEXT || ' ' || owner_id FROM enemies WHERE id = :draft), 'published ' || :gm, 'GM publishes an enemy draft');

SELECT test.login(:claude);
INSERT INTO enemies (id, name, status, owner_id) VALUES ('e0000000-0000-4000-8000-000000000004', 'Abishai', 'draft', :claude);
SELECT test.login(:gm);
SELECT discard_draft('enemy', 'e0000000-0000-4000-8000-000000000004');
SELECT test.eq((SELECT count(*) FROM enemies WHERE id = 'e0000000-0000-4000-8000-000000000004'), 0::BIGINT, 'GM discards an enemy draft');

-- ── NPCs carry combat stats ───────────────────────────────────────────────
INSERT INTO people (name, combat_stats, owner_id) VALUES ('Mholure Uul', '{"gs": "4/5/20"}', :gm);
DO $$ BEGIN
  INSERT INTO people (name, combat_stats) VALUES ('Kaputt', '"text"');
  RAISE EXCEPTION 'FAIL combat_stats as text was allowed';
EXCEPTION WHEN check_violation THEN RAISE NOTICE 'ok   combat_stats is an object';
END $$;
ROLLBACK;
