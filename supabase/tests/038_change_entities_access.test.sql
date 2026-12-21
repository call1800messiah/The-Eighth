\set ON_ERROR_STOP 1
\set QUIET 1
\set gm '\'00000000-0000-4000-8000-00000000000a\''
\set p1 '\'00000000-0000-4000-8000-00000000000b\''
\set p2 '\'00000000-0000-4000-8000-00000000000c\''
\set claude '\'00000000-0000-4000-8000-00000000000d\''
\set i1 '\'e3800000-0000-4000-8000-000000000001\''
\set i2 '\'e3800000-0000-4000-8000-000000000002\''
\set own '\'e3800000-0000-4000-8000-000000000003\''
\set portrait '\'e3800000-0000-4000-8000-000000000004\''
\set nara '\'e3800000-0000-4000-8000-000000000011\''
\echo '038 change entities access'
BEGIN;

INSERT INTO rules_config (tenant, edition, addable_rule_types) VALUES ('the-eighth', 4, '{}');

-- ── Fixture ───────────────────────────────────────────────────────────────
SELECT test.login(:gm);
INSERT INTO images (id, storage_path, kind) VALUES
  (:i1, 'images/' || :i1 || '/a.png', 'scene'),
  (:i2, 'images/' || :i2 || '/b.png', 'scene'),
  (:portrait, 'images/' || :portrait || '/nara.png', 'portrait');
INSERT INTO people (id, name) VALUES (:nara, 'Nara');
SELECT set_display_image('person', :nara, 'portrait', :portrait);

CREATE TEMP TABLE result (types TEXT[]);
GRANT ALL ON result TO authenticated;
CREATE FUNCTION pg_temp.seen(p_type TEXT, p_id UUID, p_user UUID) RETURNS BOOLEAN LANGUAGE sql AS $$
  SELECT EXISTS (SELECT 1 FROM document_access WHERE entity_type = p_type AND entity_id = p_id AND user_id = p_user)
$$;

-- ── Grant on several items at once ────────────────────────────────────────
INSERT INTO result SELECT change_entities_access('image', ARRAY[:i1, :i2]::UUID[], ARRAY[:p1]::UUID[], '{}');
SELECT test.eq(pg_temp.seen('image', :i1, :p1) AND pg_temp.seen('image', :i2, :p1), TRUE, 'grants p1 on both images');
SELECT test.eq((SELECT types FROM result), ARRAY['image'], 'returns the changed entity types');

-- ── Grant and revoke together; others stay ────────────────────────────────
SELECT change_entities_access('image', ARRAY[:i1]::UUID[], ARRAY[:p2]::UUID[], '{}');
SELECT change_entities_access('image', ARRAY[:i1, :i2]::UUID[], ARRAY[:p2]::UUID[], ARRAY[:p1]::UUID[]);
SELECT test.eq(pg_temp.seen('image', :i1, :p1) OR pg_temp.seen('image', :i2, :p1), FALSE, 'revokes p1 on both');
SELECT test.eq(pg_temp.seen('image', :i1, :p2) AND pg_temp.seen('image', :i2, :p2), TRUE, 'grants p2 on both');

-- ── A user in both lists ends revoked ─────────────────────────────────────
SELECT change_entities_access('image', ARRAY[:i1]::UUID[], ARRAY[:p2]::UUID[], ARRAY[:p2]::UUID[]);
SELECT test.eq(pg_temp.seen('image', :i1, :p2), FALSE, 'a user in grant and revoke is revoked');
SELECT test.eq(pg_temp.seen('image', :i2, :p2), TRUE, 'an item not in the call is untouched');

-- ── An entity's display images follow ─────────────────────────────────────
TRUNCATE result;
INSERT INTO result SELECT change_entities_access('person', ARRAY[:nara]::UUID[], ARRAY[:p1]::UUID[], '{}');
SELECT test.eq(pg_temp.seen('person', :nara, :p1), TRUE, 'grants on the person');
SELECT test.eq(pg_temp.seen('image', :portrait, :p1), TRUE, 'and on its portrait');
SELECT test.eq((SELECT 'image' = ANY (types) AND 'person' = ANY (types) FROM result), TRUE, 'returns both types');

-- ── No items: nothing happens ─────────────────────────────────────────────
SELECT test.eq(cardinality(change_entities_access('image', '{}', ARRAY[:p1]::UUID[], '{}')), 0, 'no items, no types');

-- ── All or nothing: one refused item changes none ─────────────────────────
SELECT test.login(:p1);
INSERT INTO images (id, storage_path, kind) VALUES (:own, 'images/' || :own || '/mine.png', 'scene');
SELECT test.denied(
  format('SELECT change_entities_access(%L, ARRAY[%L, %L]::UUID[], ARRAY[%L]::UUID[], %L)', 'image', :own, :portrait, :p2, '{}'),
  'a player cannot share an image that is not theirs');
SELECT test.login(:gm);
SELECT test.eq(pg_temp.seen('image', :own, :p2), FALSE, 'and their own image in the same call is unchanged');

-- ── All or nothing, also for a revoke only, on an item without visible rows ─
SELECT test.login(:gm);
SELECT change_entities_access('image', ARRAY[:i1]::UUID[], ARRAY[:p2]::UUID[], '{}');
SELECT test.login(:p1);
SELECT change_entities_access('image', ARRAY[:own]::UUID[], ARRAY[:p2]::UUID[], '{}');
SELECT test.denied(
  format('SELECT change_entities_access(%L, ARRAY[%L, %L]::UUID[], %L, ARRAY[%L]::UUID[])', 'image', :own, :i1, '{}', :p2),
  'a revoke on an item the player may not share is refused');
SELECT test.login(:gm);
SELECT test.eq(pg_temp.seen('image', :own, :p2), TRUE, 'and their own image in the same call keeps p2');
SELECT test.eq(pg_temp.seen('image', :i1, :p2), TRUE, 'and the other image keeps p2');
SELECT test.login(:p1);
SELECT change_entities_access('image', ARRAY[:own]::UUID[], '{}', ARRAY[:p2]::UUID[]);

-- ── Their own items alone work ────────────────────────────────────────────
SELECT test.login(:p1);
SELECT change_entities_access('image', ARRAY[:own]::UUID[], ARRAY[:p2]::UUID[], '{}');
SELECT test.login(:gm);
SELECT test.eq(pg_temp.seen('image', :own, :p2), TRUE, 'a player shares their own image');

-- ── The assistant and anon ────────────────────────────────────────────────
SELECT test.login(:claude);
SELECT test.denied(
  format('SELECT change_entities_access(%L, ARRAY[%L]::UUID[], ARRAY[%L]::UUID[], %L)', 'image', :i2, :p1, '{}'),
  'the assistant cannot share');
SELECT test.login(NULL);
SELECT test.denied(
  format('SELECT change_entities_access(%L, ARRAY[%L]::UUID[], ARRAY[%L]::UUID[], %L)', 'image', :i2, :p1, '{}'),
  'anon cannot call it');

ROLLBACK;
