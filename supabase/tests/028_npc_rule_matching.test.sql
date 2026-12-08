\set ON_ERROR_STOP 1
\set QUIET 1
\set gm '\'00000000-0000-4000-8000-00000000000a\''
\set claude '\'00000000-0000-4000-8000-00000000000d\''
\set schwimmen '\'f2800000-0000-4000-8000-000000000001\''
\set angst '\'f2800000-0000-4000-8000-000000000002\''
\set eisern '\'f2800000-0000-4000-8000-000000000003\''
\set finte '\'f2800000-0000-4000-8000-000000000004\''
\set lebewesen '\'f2800000-0000-4000-8000-000000000005\''
\echo '028 npc rule matching'
BEGIN;
INSERT INTO rules (id, category, name) VALUES
  (:schwimmen, 'skill', 'Schwimmen'),
  (:angst, 'disadvantage', 'Angst vor Feuer'),
  (:eisern, 'advantage', 'Eisern'),
  (:finte, 'feat', 'Finte'),
  (:lebewesen, 'advantage', 'Aquatisches Lebewesen I');

-- ── The schema names the categories ───────────────────────────────────────
SELECT test.eq((SELECT f->'categories' FROM jsonb_array_elements(the_eighth_enemy_schema()->'fields') f WHERE f->>'key' = 'skills'),
  '["skill"]'::JSONB, 'Talente match skills');
SELECT test.eq((SELECT f->'categories' FROM jsonb_array_elements(the_eighth_enemy_schema()->'fields') f WHERE f->>'key' = 'traits'),
  '["advantage", "disadvantage"]'::JSONB, 'Vor-/Nachteile match advantages, then disadvantages');

-- ── GM creates an NPC; names are matched to rules ─────────────────────────
SELECT test.login(:gm);
SELECT create_person_with_stats(
  'Loualil',
  '{"equipment": ["Dreizack"]}',
  p_rule_names => '[
    {"field": "skills", "categories": ["skill"], "entry": "schwimmen 6", "name": "schwimmen", "value": 6, "fallback": "schwimmen 6"},
    {"field": "skills", "categories": ["skill"], "entry": "Selbstberherrschung 5", "name": "Selbstberherrschung", "value": 5, "fallback": "Selbstberherrschung 5"},
    {"field": "skills", "categories": ["skill"], "entry": "Schwimmen", "name": "Schwimmen", "value": null, "fallback": "Schwimmen"},
    {"field": "traits", "categories": ["advantage", "disadvantage"], "entry": "Angst vor Feuer 6", "name": "Angst vor Feuer", "value": 6, "fallback": "Angst vor Feuer 6"},
    {"field": "traits", "categories": ["advantage", "disadvantage"], "entry": "Eisern", "name": "Eisern", "value": null, "fallback": "Eisern"},
    {"field": "traits", "categories": ["advantage", "disadvantage"], "entry": "Aquatisches Lebewesen I", "name": "Aquatisches Lebewesen I", "value": null, "fallback": "Aquatisches Lebewesen I"},
    {"field": "feats", "categories": ["feat"], "entry": "Finte", "name": "Finte", "value": null, "fallback": {"name": "Finte"}},
    {"field": "feats", "categories": ["feat"], "entry": "Mehrhändiger Kampf I", "name": "Mehrhändiger Kampf I", "value": null, "fallback": {"name": "Mehrhändiger Kampf I"}}
  ]'
) AS npc \gset

SELECT test.eq((SELECT value FROM person_skills WHERE person_id = :'npc' AND rule_id = :schwimmen), 6,
  'a skill is matched ignoring case, with its value');
SELECT test.eq((SELECT level FROM person_disadvantages WHERE person_id = :'npc' AND rule_id = :angst), '6',
  'a disadvantage is matched with its level');
SELECT test.eq((SELECT count(*) FROM person_advantages WHERE person_id = :'npc' AND rule_id = :eisern AND level IS NULL), 1::BIGINT,
  'an advantage without a number has no level');
SELECT test.eq((SELECT count(*) FROM person_advantages WHERE person_id = :'npc' AND rule_id = :lebewesen), 1::BIGINT,
  'a rule name that ends like a number is matched whole');
SELECT test.eq((SELECT count(*) FROM person_feats WHERE person_id = :'npc' AND rule_id = :finte), 1::BIGINT,
  'a name-only feat is linked when a rule has its name');
SELECT test.eq((SELECT combat_stats FROM people WHERE id = :'npc'),
  '{"equipment": ["Dreizack"], "skills": ["Selbstberherrschung 5", "Schwimmen"], "feats": [{"name": "Mehrhändiger Kampf I"}]}'::JSONB,
  'unmatched entries, and a skill without a value, stay in combat stats as they were');

-- ── Claude: the same for its draft ────────────────────────────────────────
SELECT test.login(:claude);
SELECT create_person_with_stats('Mholur', NULL, p_status => 'draft', p_rule_names => '[
    {"field": "skills", "categories": ["skill"], "entry": "Schwimmen 6", "name": "Schwimmen", "value": 6, "fallback": "Schwimmen 6"},
    {"field": "traits", "categories": ["advantage", "disadvantage"], "entry": "Eisern", "name": "Eisern", "value": null, "fallback": "Eisern"},
    {"field": "traits", "categories": ["advantage", "disadvantage"], "entry": "Angst vor Feuer 3", "name": "Angst vor Feuer", "value": 3, "fallback": "Angst vor Feuer 3"}
  ]') AS draft \gset
SELECT test.eq((SELECT count(*) FROM person_skills WHERE person_id = :'draft'), 1::BIGINT, 'assistant writes skills of its draft');
SELECT test.eq((SELECT count(*) FROM person_advantages WHERE person_id = :'draft'), 1::BIGINT, 'and advantages');
SELECT test.eq((SELECT count(*) FROM person_disadvantages WHERE person_id = :'draft'), 1::BIGINT, 'and disadvantages');
SELECT test.eq(test.affected($$UPDATE person_skills SET value = 1 WHERE person_id = (SELECT id FROM people WHERE name = 'Loualil')$$), 0,
  'assistant cannot change skills of a published person');
ROLLBACK;
