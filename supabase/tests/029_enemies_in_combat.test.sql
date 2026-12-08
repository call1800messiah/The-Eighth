\set ON_ERROR_STOP 1
\set QUIET 1
\set gm '\'00000000-0000-4000-8000-00000000000a\''
\set p1 '\'00000000-0000-4000-8000-00000000000b\''
\set sess '\'c0000000-0000-4000-8000-0000000000a1\''
\set krieger '\'e0000000-0000-4000-8000-0000000000a1\''
\echo '029 enemies in combat'
BEGIN;
INSERT INTO rules_config (tenant, edition, addable_rule_types) VALUES ('the-eighth', 4, '{}')
  ON CONFLICT (tenant) DO NOTHING;
SELECT test.eq((SELECT health_thresholds FROM rules_config WHERE tenant = 'the-eighth'), '[75, 50, 25]'::JSONB, 'default health thresholds');
DO $$
DECLARE bad TEXT;
BEGIN
  FOREACH bad IN ARRAY ARRAY['[25, 50, 75]', '[75, 50, 50]', '[100, 50, 25]', '[75, 50, 0]', '[75, 50]', '{"a": 1}', '[75, 50, "25"]'] LOOP
    BEGIN
      UPDATE rules_config SET health_thresholds = bad::JSONB WHERE tenant = 'the-eighth';
      RAISE EXCEPTION 'FAIL thresholds %: was accepted', bad;
    EXCEPTION WHEN check_violation THEN
      RAISE NOTICE 'ok   thresholds % refused', bad;
    END;
  END LOOP;
END $$;
UPDATE rules_config SET health_thresholds = '[80, 60, 30]' WHERE tenant = 'the-eighth';
SELECT test.eq((SELECT health_thresholds FROM rules_config WHERE tenant = 'the-eighth'), '[80, 60, 30]'::JSONB, 'valid thresholds accepted');
UPDATE rules_config SET health_thresholds = '[75, 50, 25]' WHERE tenant = 'the-eighth';

SELECT test.login(:gm);
INSERT INTO combat_sessions (id, name) VALUES (:sess, 'Hinterhalt');
INSERT INTO combat_maps (combat_session_id) VALUES (:sess);
INSERT INTO enemies (id, name, stats, owner_id) VALUES (:krieger, 'Mholuren-Krieger', '{"lep": 30}', :gm);

-- ── three instances ───────────────────────────────────────────────────────
SELECT count(*) AS n FROM add_enemy_combatants(:sess, :krieger, 'Mholuren-Krieger', '{"lep": 30}',
  '[{"type": "lep", "current": 30, "max": 30}]', ARRAY[12, 9, 7]) \gset
SELECT test.eq(:n::BIGINT, 3::BIGINT, 'three ids come back');
SELECT test.eq((SELECT string_agg(name, ',' ORDER BY initiative DESC) FROM combatants WHERE combat_session_id = :sess),
  'Mholuren-Krieger 1,Mholuren-Krieger 2,Mholuren-Krieger 3', 'numbered 1..3 in instance order');
SELECT test.eq((SELECT string_agg(initiative::TEXT, ',' ORDER BY name) FROM combatants WHERE combat_session_id = :sess), '12,9,7', 'initiatives are stored');
SELECT test.eq((SELECT count(*) FROM combatants WHERE combat_session_id = :sess AND enemy_id = :krieger AND stats = '{"lep": 30}'), 3::BIGINT, 'enemy_id and stats are stored');
SELECT test.eq((SELECT count(*) FROM combatant_attributes a JOIN combatants c ON c.id = a.combatant_id
  WHERE c.combat_session_id = :sess AND a.type = 'lep' AND a.current = 30 AND a.max = 30), 3::BIGINT, 'one lep row each');
SELECT test.eq((SELECT count(*) FROM combat_tokens), 0::BIGINT, 'no tokens without positions');

-- ── numbering continues ───────────────────────────────────────────────────
SELECT count(*) AS _n FROM add_enemy_combatants(:sess, :krieger, 'Mholuren-Krieger', '{}', '[]', ARRAY[5, 5]) \gset
SELECT test.eq((SELECT string_agg(right(name, 1), ',' ORDER BY name) FROM combatants WHERE combat_session_id = :sess), '1,2,3,4,5', 'continues with 4 and 5');
DELETE FROM combatants WHERE name = 'Mholuren-Krieger 5';
UPDATE combatants SET name = 'Anführer' WHERE name = 'Mholuren-Krieger 2';
SELECT count(*) AS _n FROM add_enemy_combatants(:sess, :krieger, 'Mholuren-Krieger', '{}', '[]', ARRAY[1]) \gset
SELECT test.eq((SELECT count(*) FROM combatants WHERE name = 'Mholuren-Krieger 5'), 1::BIGINT, 'the next one is 5 again');
SELECT test.eq((SELECT count(*) FROM combatant_attributes a JOIN combatants c ON c.id = a.combatant_id WHERE c.name = 'Mholuren-Krieger 4'), 0::BIGINT, 'attributes [] writes no rows');

-- ── regex characters ──────────────────────────────────────────────────────
SELECT count(*) AS _n FROM add_enemy_combatants(:sess, NULL, 'Ork (Hauptmann)', '{}', '[]', ARRAY[3]) \gset
SELECT count(*) AS _n FROM add_enemy_combatants(:sess, NULL, 'Ork (Hauptmann)', '{}', '[]', ARRAY[3]) \gset
SELECT test.eq((SELECT string_agg(name, ',' ORDER BY name) FROM combatants WHERE name LIKE 'Ork%'), 'Ork (Hauptmann) 1,Ork (Hauptmann) 2', 'names with regex characters number correctly');

-- ── a huge numeric suffix does not break numbering ────────────────────────
INSERT INTO combatants (combat_session_id, name, initiative) VALUES (:sess, 'Troll 99999999999', 1);
SELECT count(*) AS _n FROM add_enemy_combatants(:sess, NULL, 'Troll', '{}', '[]', ARRAY[3]) \gset
SELECT test.eq((SELECT count(*) FROM combatants WHERE name = 'Troll 1'), 1::BIGINT, 'a suffix beyond INT is ignored when numbering');

-- ── positions ─────────────────────────────────────────────────────────────
SELECT count(*) AS _n FROM add_enemy_combatants(:sess, :krieger, 'Wache', '{}', '[]', ARRAY[2, 2, 2],
  '[{"x": 10, "y": 20}, {"x": 30, "y": 40}, {"x": 50, "y": 60}]') \gset
SELECT test.eq((SELECT string_agg(t.x || '/' || t.y, ',' ORDER BY c.name) FROM combat_tokens t JOIN combatants c ON c.id = t.combatant_id),
  '10/20,30/40,50/60', 'tokens at the given positions');

-- ── refusals ──────────────────────────────────────────────────────────────
SELECT count(*) AS before FROM combatants \gset
DO $$ BEGIN
  PERFORM add_enemy_combatants('c0000000-0000-4000-8000-0000000000a1', NULL, 'Falsch', '{}', '[]', ARRAY[1, 2], '[{"x": 1, "y": 1}]');
  RAISE EXCEPTION 'FAIL wrong position count was allowed';
EXCEPTION WHEN invalid_parameter_value THEN RAISE NOTICE 'ok   positions must match the count';
END $$;
SELECT test.eq((SELECT count(*) FROM combatants), :before::BIGINT, 'a refused call writes nothing');
DO $$ BEGIN
  PERFORM add_enemy_combatants('c0000000-0000-4000-8000-0000000000a1', NULL, 'Leer', '{}', '[]', ARRAY[]::INT[]);
  RAISE EXCEPTION 'FAIL empty initiatives were allowed';
EXCEPTION WHEN invalid_parameter_value THEN RAISE NOTICE 'ok   no instances are refused';
END $$;
DO $$ BEGIN
  PERFORM add_enemy_combatants('c0000000-0000-4000-8000-0000000000a1', NULL, 'Horde', '{}', '[]', array_fill(1, ARRAY[51]));
  RAISE EXCEPTION 'FAIL 51 instances were allowed';
EXCEPTION WHEN invalid_parameter_value THEN RAISE NOTICE 'ok   more than 50 instances are refused';
END $$;
DO $$ BEGIN
  PERFORM add_enemy_combatants('c0000000-0000-4000-8000-0000000000ff', NULL, 'Geist', '{}', '[]', ARRAY[1]);
  RAISE EXCEPTION 'FAIL unknown session was allowed';
EXCEPTION WHEN invalid_parameter_value THEN RAISE NOTICE 'ok   an unknown session is refused';
END $$;

SELECT test.login(:p1);
SELECT count(*) AS before FROM combatants \gset
SELECT test.denied($$SELECT add_enemy_combatants('c0000000-0000-4000-8000-0000000000a1', NULL, 'Spieler', '{}', '[]', ARRAY[1])$$, 'a player cannot add enemies');
SELECT test.eq((SELECT count(*) FROM combatants), :before::BIGINT, 'and nothing is written');

-- ── deleting the enemy keeps the combatants ───────────────────────────────
SELECT test.login(:gm);
DELETE FROM enemies WHERE id = :krieger;
SELECT test.eq((SELECT count(*) FROM combatants WHERE enemy_id IS NOT NULL), 0::BIGINT, 'deleting the enemy clears enemy_id');
SELECT test.eq((SELECT count(*) FROM combatants WHERE name LIKE 'Mholuren-Krieger %'), 4::BIGINT, 'the combatants stay');
ROLLBACK;
