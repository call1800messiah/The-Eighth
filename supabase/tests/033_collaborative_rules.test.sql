\set ON_ERROR_STOP 1
\set QUIET 1
\set gm '\'00000000-0000-4000-8000-00000000000a\''
\set p1 '\'00000000-0000-4000-8000-00000000000b\''
\set claude '\'00000000-0000-4000-8000-00000000000d\''
\set seeded '\'e0000000-0000-4000-8000-0000000000e1\''
\set custom '\'e0000000-0000-4000-8000-0000000000e2\''
\echo '033 collaborative rules'
BEGIN;

INSERT INTO rules (id, name, category, is_static) VALUES (:seeded, 'Wuchtschlag', 'feat', true);
INSERT INTO rules (id, name, category, is_custom) VALUES (:custom, 'Finte', 'feat', true);

-- Players add and edit rules for their characters, seeded ones included.
SELECT test.login(:p1);
INSERT INTO rules (name, category, is_custom) VALUES ('Meisterparade', 'feat', true);
SELECT test.eq((SELECT count(*)::INT FROM rules WHERE name = 'Meisterparade'), 1, 'a player adds a rule');
SELECT test.eq(test.affected(format('UPDATE rules SET description = %L WHERE id = %L', 'neu', 'e0000000-0000-4000-8000-0000000000e1')), 1, 'a player edits a seeded rule');
SELECT test.eq(test.affected(format('UPDATE rules SET description = %L WHERE id = %L', 'neu', 'e0000000-0000-4000-8000-0000000000e2')), 1, 'a player edits a custom rule');

-- Deleting stays with the GM.
SELECT test.eq(test.affected(format('DELETE FROM rules WHERE id = %L', 'e0000000-0000-4000-8000-0000000000e2')), 0, 'a player cannot delete a rule');
SELECT test.login(:gm);
SELECT test.eq(test.affected(format('DELETE FROM rules WHERE id = %L', 'e0000000-0000-4000-8000-0000000000e2')), 1, 'the GM deletes a custom rule');

-- Signed-out visitors and the assistant still cannot write.
SELECT test.login(NULL);
SELECT test.denied($$INSERT INTO rules (name, category) VALUES ('Anonym', 'feat')$$, 'anon cannot add a rule');
SELECT test.login(:claude);
SELECT test.denied($$INSERT INTO rules (name, category) VALUES ('Claude', 'feat')$$, 'the assistant cannot add a rule');
SELECT test.eq(test.affected(format('UPDATE rules SET description = %L WHERE id = %L', 'x', 'e0000000-0000-4000-8000-0000000000e1')), 0, 'the assistant cannot edit a rule');

ROLLBACK;
