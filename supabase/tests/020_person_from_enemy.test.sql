\set ON_ERROR_STOP 1
\set QUIET 1
\set gm '\'00000000-0000-4000-8000-00000000000a\''
\set p1 '\'00000000-0000-4000-8000-00000000000b\''
\set claude '\'00000000-0000-4000-8000-00000000000d\''
\set feat '\'f0000000-0000-4000-8000-000000000001\''
\echo '020 person from enemy'
BEGIN;
INSERT INTO allowed_attributes (tenant, name, short_code, display_style, sort_order) VALUES
  ('the-eighth', 'Lebensenergie', 'lep', 'bar', 1),
  ('the-eighth', 'Rüstungsschutz', 'rs', 'number', 2)
  ON CONFLICT DO NOTHING;
INSERT INTO rules (id, category, name) VALUES (:feat, 'feat', 'Wuchtschlag');

-- ── GM creates an NPC in one go ───────────────────────────────────────────
SELECT test.login(:gm);
SELECT create_person_with_stats(
  'Mholure Uul',
  '{"gs": "4/5/20", "attacks": [{"id": "a1", "name": "Dreizack", "at": 12, "tp": "1W6+4"}]}',
  '[{"type": "lep", "value": 30}, {"type": "rs", "value": 2}]',
  ARRAY[:feat]::UUID[],
  '[{"content": "**Besonderheiten:** Zieht Opfer unter Wasser."}]'
) AS uul \gset
SELECT test.eq((SELECT owner_id FROM people WHERE id = :'uul'), :gm::UUID, 'the NPC belongs to its creator');
SELECT test.eq((SELECT combat_stats->>'gs' FROM people WHERE id = :'uul'), '4/5/20', 'combat stats are stored');
SELECT test.eq((SELECT count(*) FROM person_attributes WHERE person_id = :'uul' AND current = max), 2::BIGINT, 'attributes are stored, full');
SELECT test.eq((SELECT rule_id FROM person_feats WHERE person_id = :'uul'), :feat::UUID, 'feats are linked');
SELECT test.eq((SELECT type::TEXT FROM info_boxes WHERE entity_id = :'uul'), 'note', 'special rules become a note');

INSERT INTO rules (id, category, name, is_custom)
VALUES ('f0000000-0000-4000-8000-000000000002', 'feat', 'Alter Name', true);
DELETE FROM rules WHERE id = 'f0000000-0000-4000-8000-000000000002';
SELECT create_person_with_stats(
  'Ork mit gelöschter Sonderfertigkeit',
  '{"feats": [{"name": "Finte"}]}',
  p_feat_refs => '[{"field": "feats", "rule_id": "f0000000-0000-4000-8000-000000000002", "name": "Gespeicherter Name"},
                   {"field": "feats", "rule_id": "f0000000-0000-4000-8000-000000000001", "name": "Wuchtschlag"}]'
) AS ork \gset
SELECT test.eq((SELECT combat_stats->'feats' FROM people WHERE id = :'ork'),
  '[{"name": "Finte"}, {"name": "Gespeicherter Name"}]'::JSONB,
  'a deleted feat is copied as its stored name beside name-only feats');
SELECT test.eq((SELECT rule_id FROM person_feats WHERE person_id = :'ork'), :feat::UUID,
  'the remaining linked feat still creates its junction row');

DO $$ BEGIN
  PERFORM create_person_with_stats('Kaputt', NULL, '[{"type": "xyz", "value": 1}]');
  RAISE EXCEPTION 'FAIL unknown attribute was allowed';
EXCEPTION WHEN invalid_parameter_value THEN RAISE NOTICE 'ok   unknown attributes are refused';
END $$;
SELECT test.eq((SELECT count(*) FROM people WHERE name = 'Kaputt'), 0::BIGINT, 'a refused NPC leaves nothing behind');
SELECT test.eq((SELECT create_person_with_stats('Leer', '{}') IS NOT NULL), true, 'an empty stat block is fine');
SELECT test.eq((SELECT combat_stats FROM people WHERE name = 'Leer'), NULL::JSONB, 'and stores no combat stats');

-- ── Claude: only as a draft, attributes and feats included ────────────────
SELECT test.login(:claude);
SELECT test.denied($$SELECT create_person_with_stats('Späher', NULL, '[{"type": "lep", "value": 20}]')$$, 'assistant cannot create a published NPC');
SELECT create_person_with_stats('Späher', NULL, '[{"type": "lep", "value": 20}]', ARRAY['f0000000-0000-4000-8000-000000000001']::UUID[], '[]', 'draft') AS spaeher \gset
SELECT test.eq((SELECT count(*) FROM person_attributes WHERE person_id = :'spaeher'), 1::BIGINT, 'assistant writes attributes of its draft');
SELECT test.eq((SELECT count(*) FROM person_feats WHERE person_id = :'spaeher'), 1::BIGINT, 'assistant writes feats of its draft');
SELECT test.eq(test.affected($$UPDATE person_attributes SET current = 1 WHERE person_id = (SELECT id FROM people WHERE name = 'Mholure Uul')$$), 0, 'assistant cannot change attributes of a published person');
SELECT test.denied($$INSERT INTO person_feats (person_id, rule_id) SELECT id, 'f0000000-0000-4000-8000-000000000001' FROM people WHERE name = 'Leer'$$, 'assistant cannot add feats to a published person');

-- ── Players: only as they could by hand ───────────────────────────────────
SELECT test.login(:p1);
SELECT test.eq((SELECT create_person_with_stats('Mein Held') IS NOT NULL), true, 'players can create their own person');
ROLLBACK;
