\set ON_ERROR_STOP 1
BEGIN;

-- Use the same insert and ordering as transform-and-migrate after db reset.
SET LOCAL ROLE service_role;
INSERT INTO rules_config (tenant, edition, addable_rule_types)
VALUES ('the-eighth', 4, '{}'), ('tde5', 5, '{}');
RESET ROLE;
CREATE TEMP TABLE seeded AS SELECT tenant, enemy_schema FROM rules_config;

-- Compare the entire fresh schema with the one an existing DSA 4 install received.
\ir ../migrations/021_enemy_schema_fields.sql
SELECT test.eq(
  (SELECT enemy_schema FROM seeded WHERE tenant = 'the-eighth'),
  (SELECT enemy_schema FROM rules_config WHERE tenant = 'the-eighth'),
  'fresh the-eighth seed includes every revised DSA 4 field'
);
SELECT test.eq((SELECT enemy_schema IS NULL FROM seeded WHERE tenant = 'tde5'), true,
  'fresh tde5 seed leaves the enemy schema empty');

DELETE FROM rules_config WHERE tenant = 'the-eighth';
INSERT INTO rules_config (tenant, edition, addable_rule_types, enemy_schema)
VALUES ('the-eighth', 4, '{}', '{"fields": []}');
SELECT test.eq((SELECT enemy_schema FROM rules_config WHERE tenant = 'the-eighth'),
  '{"fields": []}'::jsonb, 'seeding preserves an explicitly supplied schema');
ROLLBACK;
