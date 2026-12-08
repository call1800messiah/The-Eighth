\set ON_ERROR_STOP 1
BEGIN;

-- Match the tenant seeding and upload roles used by the app and importer.
SET LOCAL ROLE service_role;
INSERT INTO rules_config (tenant, edition, addable_rule_types)
VALUES ('the-eighth', 4, '{}'), ('tde5', 5, '{}');
RESET ROLE;
SELECT test.eq((SELECT public FROM storage.buckets WHERE id = 'tde5'), true,
  'seeding tde5 provisions its public image bucket');
INSERT INTO storage.buckets (id, name, public) VALUES ('unconfigured', 'unconfigured', true);

SELECT test.login('00000000-0000-4000-8000-00000000000a');
INSERT INTO enemies (id, name) VALUES ('e2600000-0000-4000-8000-000000000001', 'Ork');
INSERT INTO storage.objects (bucket_id, name) VALUES
  ('the-eighth', 'enemies/e2600000-0000-4000-8000-000000000001/ork.webp'),
  ('tde5', 'enemies/e2600000-0000-4000-8000-000000000001/ork.webp');
SELECT test.eq((SELECT count(*) FROM storage.objects WHERE name LIKE 'enemies/%'), 2::BIGINT,
  'GMs can upload and select enemy images in each configured bucket');
SELECT test.eq(test.affected($$
  UPDATE storage.objects SET name = 'enemies/e2600000-0000-4000-8000-000000000001/replacement.webp'
  WHERE bucket_id = 'tde5'
$$), 1, 'GMs can update an image in the tde5 bucket');
SELECT test.denied($$
  INSERT INTO storage.objects (bucket_id, name)
  VALUES ('unconfigured', 'enemies/e2600000-0000-4000-8000-000000000001/ork.webp')
$$, 'the enemy policies do not grant writes to unrelated buckets');
SELECT test.denied($$
  INSERT INTO storage.objects (bucket_id, name)
  VALUES ('tde5', 'enemies/e2600000-0000-4000-8000-000000000002/missing.webp')
$$, 'uploads still require an existing enemy');

SELECT test.login('00000000-0000-4000-8000-00000000000b');
SELECT test.denied($$
  INSERT INTO storage.objects (bucket_id, name)
  VALUES ('tde5', 'enemies/e2600000-0000-4000-8000-000000000001/player.webp')
$$, 'players cannot upload enemy images in the tde5 bucket');
SELECT test.eq(test.affected($$DELETE FROM storage.objects WHERE bucket_id = 'tde5'$$), 0,
  'players cannot remove enemy images in the tde5 bucket');

SELECT test.login('00000000-0000-4000-8000-00000000000d');
SELECT test.denied($$
  INSERT INTO storage.objects (bucket_id, name)
  VALUES ('tde5', 'enemies/e2600000-0000-4000-8000-000000000001/assistant.webp')
$$, 'the assistant cannot upload enemy images in the tde5 bucket');

SELECT test.login('00000000-0000-4000-8000-00000000000a');
DELETE FROM enemies WHERE id = 'e2600000-0000-4000-8000-000000000001';
SELECT test.eq(test.affected($$DELETE FROM storage.objects WHERE name LIKE 'enemies/%'$$), 2,
  'GMs can remove leftover images in both configured buckets');
ROLLBACK;
