\set ON_ERROR_STOP 1
BEGIN;

-- Use the same insert and ordering as transform-and-migrate after db reset.
SET LOCAL ROLE service_role;
INSERT INTO rules_config (tenant, edition, addable_rule_types)
VALUES ('the-eighth', 4, '{}'), ('tde5', 5, '{}');
RESET ROLE;
CREATE TEMP TABLE seeded AS SELECT tenant, enemy_schema FROM rules_config;

-- The fresh seed is the current DSA 4 schema (021's fields, 028's rule
-- categories), which later migrations also give existing installs.
SELECT test.eq(
  (SELECT enemy_schema FROM seeded WHERE tenant = 'the-eighth'),
  the_eighth_enemy_schema(),
  'fresh the-eighth seed is the current DSA 4 schema'
);
SELECT test.eq(
  (SELECT string_agg(f->>'key', ',' ORDER BY i) FROM seeded, jsonb_array_elements(enemy_schema->'fields') WITH ORDINALITY AS e(f, i)
   WHERE tenant = 'the-eighth'),
  'mu,kl,in,ch,ff,ge,ko,kk,ini,lep,aup,asp,rs,mr,gs,size,attacks,traits,feats,skills,equipment,special,source',
  'with every revised DSA 4 field'
);
SELECT test.eq((SELECT enemy_schema IS NULL FROM seeded WHERE tenant = 'tde5'), true,
  'fresh tde5 seed leaves the enemy schema empty');

DELETE FROM rules_config WHERE tenant = 'the-eighth';
INSERT INTO rules_config (tenant, edition, addable_rule_types, enemy_schema)
VALUES ('the-eighth', 4, '{}', '{"fields": []}');
SELECT test.eq((SELECT enemy_schema FROM rules_config WHERE tenant = 'the-eighth'),
  '{"fields": []}'::jsonb, 'seeding preserves an explicitly supplied schema');
ROLLBACK;
