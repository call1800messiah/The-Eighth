\set ON_ERROR_STOP 1
\set QUIET 1
\set gm '\'00000000-0000-4000-8000-00000000000a\''
\set p1 '\'00000000-0000-4000-8000-00000000000b\''
\set claude '\'00000000-0000-4000-8000-00000000000d\''
\set base '\'e3000000-0000-4000-8000-000000000001\''
\set variant '\'e3000000-0000-4000-8000-000000000002\''
\set late '\'e3000000-0000-4000-8000-000000000003\''
\echo '023 delete_enemy'
BEGIN;
SELECT test.login(:gm);
INSERT INTO enemies (id, name, stats, owner_id) VALUES (:base, 'Ork', '{"lep": 30}', :gm);
INSERT INTO enemies (id, name, parent_id, stats, owner_id) VALUES (:variant, 'Ork-Häuptling', :base, '{"lep": 40}', :gm);

-- ── A variant the caller does not know about stops everything ─────────────
SELECT test.login(:claude);
INSERT INTO enemies (id, name, parent_id, status, owner_id) VALUES (:late, 'Ork-Späher', :base, 'draft', :claude);
SELECT test.login(:gm);
DO $$ BEGIN
  PERFORM delete_enemy('e3000000-0000-4000-8000-000000000001',
    '[{"id": "e3000000-0000-4000-8000-000000000002"}]');
  RAISE EXCEPTION 'FAIL deleted with an unknown variant';
EXCEPTION WHEN serialization_failure THEN RAISE NOTICE 'ok   an unknown variant stops the delete';
END $$;
SELECT test.eq((SELECT count(*) FROM enemies WHERE id IN (:base, :variant, :late)), 3::BIGINT, 'and nothing was changed');

-- ── Players cannot ────────────────────────────────────────────────────────
SELECT test.login(:p1);
DO $$ BEGIN
  PERFORM delete_enemy('e3000000-0000-4000-8000-000000000001',
    '[{"id": "e3000000-0000-4000-8000-000000000002"}, {"id": "e3000000-0000-4000-8000-000000000003"}]');
  RAISE EXCEPTION 'FAIL a player deleted an enemy';
EXCEPTION WHEN no_data_found THEN RAISE NOTICE 'ok   players cannot delete enemies (they see none)';
END $$;

-- ── Flatten ───────────────────────────────────────────────────────────────
SELECT test.login(:gm);
DO $$
DECLARE
  base_id UUID := 'e3000000-0000-4000-8000-000000000001';
  variant_id UUID := 'e3000000-0000-4000-8000-000000000002';
  snapshot JSONB := '[{"id": "e3000000-0000-4000-8000-000000000002", "own_stats": {"lep": 40}, "stats": {"lep": 40}},
                      {"id": "e3000000-0000-4000-8000-000000000003", "own_stats": {}, "stats": {"lep": 30}}]';
BEGIN
  UPDATE enemies SET stats = '{"lep": 31}' WHERE id = base_id;
  BEGIN
    PERFORM delete_enemy(base_id, snapshot, true, '{"lep": 30}');
    RAISE EXCEPTION 'FAIL flattened after the base changed';
  EXCEPTION WHEN serialization_failure THEN
    PERFORM test.eq((SELECT stats FROM enemies WHERE id = base_id), '{"lep": 31}'::JSONB, 'the newer base stats survive');
  END;
  UPDATE enemies SET stats = '{"lep": 30}' WHERE id = base_id;
  UPDATE enemies SET stats = '{"lep": 41}' WHERE id = variant_id;
  BEGIN
    PERFORM delete_enemy(base_id, snapshot, true, '{"lep": 30}');
    RAISE EXCEPTION 'FAIL flattened after the variant changed';
  EXCEPTION WHEN serialization_failure THEN
    PERFORM test.eq((SELECT stats FROM enemies WHERE id = variant_id AND parent_id = base_id),
      '{"lep": 41}'::JSONB, 'the newer variant stats and parent survive');
    PERFORM test.eq((SELECT count(*) FROM enemies WHERE parent_id = base_id), 2::BIGINT, 'both variants stay attached');
  END;
  UPDATE enemies SET stats = '{"lep": 40}' WHERE id = variant_id;
END;
$$;
SELECT delete_enemy(:base,
  '[{"id": "e3000000-0000-4000-8000-000000000002", "own_stats": {"lep": 40}, "stats": {"lep": 40}},
    {"id": "e3000000-0000-4000-8000-000000000003", "own_stats": {}, "stats": {"lep": 30}}]', true, '{"lep": 30}');
SELECT test.eq((SELECT count(*) FROM enemies WHERE id = :base), 0::BIGINT, 'flatten deletes the base');
SELECT test.eq((SELECT stats::TEXT FROM enemies WHERE id = :variant AND parent_id IS NULL), '{"lep": 40}',
  'and keeps the variants standalone with their resolved stats');

-- ── Delete ────────────────────────────────────────────────────────────────
INSERT INTO enemies (id, name, owner_id) VALUES (:base, 'Goblin', :gm);
UPDATE enemies SET parent_id = :base WHERE id = :variant;
SELECT delete_enemy(:base, '[{"id": "e3000000-0000-4000-8000-000000000002"}]');
SELECT test.eq((SELECT count(*) FROM enemies WHERE id IN (:base, :variant)), 0::BIGINT, 'delete removes base and variants');

SELECT test.eq((SELECT count(*) FROM enemies WHERE id = :late), 1::BIGINT, 'an enemy without variants');
SELECT delete_enemy(:late);
SELECT test.eq((SELECT count(*) FROM enemies WHERE id = :late), 0::BIGINT, 'is deleted with no variants named');
ROLLBACK;
