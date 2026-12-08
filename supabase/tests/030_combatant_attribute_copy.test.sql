\set ON_ERROR_STOP 1
\set QUIET 1
\set gm '\'00000000-0000-4000-8000-00000000000a\''
\set p1 '\'00000000-0000-4000-8000-00000000000b\''
\set s1 '\'c0000000-0000-4000-8000-0000000000b1\''
\set s2 '\'c0000000-0000-4000-8000-0000000000b2\''
\set npc '\'a0000000-0000-4000-8000-0000000000b1\''
\echo '030 combatant attribute copy'
BEGIN;

SELECT test.login(:gm);
INSERT INTO people (id, name, owner_id) VALUES (:npc, 'Wirt', :gm);
INSERT INTO person_attributes (person_id, type, current, max) VALUES (:npc, 'lep', 30, 30), (:npc, 'mu', 12, 12);
INSERT INTO combat_sessions (id, name) VALUES (:s1, 'Eins'), (:s2, 'Zwei');

-- A player cannot read the NPC's attributes, yet adds it to a fight.
SELECT test.login(:p1);
SELECT test.eq((SELECT count(*) FROM person_attributes WHERE person_id = :npc), 0::BIGINT, 'the player cannot read the NPC attributes');
INSERT INTO combatants (combat_session_id, person_id) VALUES (:s1, :npc);
SELECT test.eq((SELECT count(*) FROM combatant_attributes a JOIN combatants c ON c.id = a.combatant_id
  WHERE c.person_id = :npc AND a.type = 'lep' AND a.current = 30 AND a.max = 30), 1::BIGINT, 'adding copies lep 30/30');
SELECT test.eq((SELECT count(*) FROM combatant_attributes a JOIN combatants c ON c.id = a.combatant_id
  WHERE c.person_id = :npc AND a.type = 'mu'), 0::BIGINT, 'a non-pool attribute is not copied');

-- A generic combatant gets nothing.
INSERT INTO combatants (combat_session_id, name) VALUES (:s1, 'Ratte');
SELECT test.eq((SELECT count(*) FROM combatant_attributes a JOIN combatants c ON c.id = a.combatant_id WHERE c.name = 'Ratte'), 0::BIGINT, 'a generic combatant has no rows');

SELECT test.login(:gm);
INSERT INTO combatants (combat_session_id, person_id) VALUES (:s2, :npc);

-- Changing the pool follows into every fight.
UPDATE person_attributes SET current = 12 WHERE person_id = :npc AND type = 'lep';
SELECT test.eq((SELECT count(*) FROM combatant_attributes a JOIN combatants c ON c.id = a.combatant_id
  WHERE c.person_id = :npc AND a.type = 'lep' AND a.current = 12 AND a.max = 30), 2::BIGINT, 'update reaches both sessions');

-- Other attributes do not create copies.
UPDATE person_attributes SET current = 5 WHERE person_id = :npc AND type = 'mu';
SELECT test.eq((SELECT count(*) FROM combatant_attributes a JOIN combatants c ON c.id = a.combatant_id
  WHERE c.person_id = :npc AND a.type = 'mu'), 0::BIGINT, 'updating mu creates no copy');

-- A new pool attribute appears in existing fights.
INSERT INTO person_attributes (person_id, type, current, max) VALUES (:npc, 'asp', 20, 25);
SELECT test.eq((SELECT count(*) FROM combatant_attributes a JOIN combatants c ON c.id = a.combatant_id
  WHERE c.person_id = :npc AND a.type = 'asp' AND a.current = 20 AND a.max = 25), 2::BIGINT, 'new asp is copied to existing combatants');

-- Deleting removes the copies.
DELETE FROM person_attributes WHERE person_id = :npc AND type = 'lep';
SELECT test.eq((SELECT count(*) FROM combatant_attributes a JOIN combatants c ON c.id = a.combatant_id
  WHERE c.person_id = :npc AND a.type = 'lep'), 0::BIGINT, 'deleting lep removes the copies');
SELECT test.eq((SELECT count(*) FROM combatant_attributes a JOIN combatants c ON c.id = a.combatant_id
  WHERE c.person_id = :npc AND a.type = 'asp'), 2::BIGINT, 'other copies stay');
-- The backfill restores copies a combatant lacks (as the migration does for old combatants).
RESET ROLE;
DELETE FROM combatant_attributes WHERE combatant_id IN (SELECT id FROM combatants WHERE person_id = :npc);
SELECT test.eq((SELECT count(*) FROM combatant_attributes a JOIN combatants c ON c.id = a.combatant_id WHERE c.person_id = :npc), 0::BIGINT, 'copies are gone before the backfill');
SELECT backfill_person_pool_copies();
SELECT test.eq((SELECT count(*) FROM combatant_attributes a JOIN combatants c ON c.id = a.combatant_id
  WHERE c.person_id = :npc AND a.type = 'asp' AND a.current = 20 AND a.max = 25), 2::BIGINT, 'backfill restores asp on both combatants');
SELECT test.eq((SELECT count(*) FROM combatant_attributes a JOIN combatants c ON c.id = a.combatant_id
  WHERE c.person_id = :npc AND a.type = 'mu'), 0::BIGINT, 'backfill copies no non-pool attribute');
SELECT test.eq((SELECT count(*) FROM combatant_attributes a JOIN combatants c ON c.id = a.combatant_id WHERE c.name = 'Ratte'), 0::BIGINT, 'backfill leaves generic combatants alone');
SELECT test.login(:p1);
SELECT test.denied($$SELECT backfill_person_pool_copies()$$, 'a player cannot call the backfill');
RESET ROLE;
SELECT test.eq((SELECT count(*) FROM pg_proc WHERE proname IN ('copy_person_pools_to_combatant', 'sync_person_pools_to_combatants')
  AND prosecdef AND proconfig @> ARRAY['search_path=public, pg_temp']), 2::BIGINT, 'both definer functions pin search_path with pg_temp');
ROLLBACK;
