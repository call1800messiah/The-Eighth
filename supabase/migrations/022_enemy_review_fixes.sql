-- Fixes from the enemy library review (#82):
--
-- * Mentions in people.combat_stats (an NPC's special rules copied from an
--   enemy) now produce backlinks: `person` is a mention source, scanned like
--   enemies.stats as one field.
-- * A published enemy cannot be a variant of a draft base, so publishing a
--   draft variant first is refused, and discarding a draft base discards its
--   draft variants with it instead of failing on the RESTRICT foreign key.

-- ============================================================================
-- MENTIONS FROM people.combat_stats
-- ============================================================================

ALTER TABLE mentions DROP CONSTRAINT mentions_source_type_check;
ALTER TABLE mentions ADD CONSTRAINT mentions_source_type_check
  CHECK (source_type IN ('achievement', 'enemy', 'historic_event', 'info_box', 'note', 'person', 'quest', 'rule'));

CREATE OR REPLACE FUNCTION mention_source_visible(p_source_type TEXT, p_source_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SET search_path = public, pg_temp
AS $$
BEGIN
  CASE p_source_type
    WHEN 'achievement'    THEN RETURN EXISTS (SELECT 1 FROM achievements WHERE id = p_source_id);
    WHEN 'enemy'          THEN RETURN EXISTS (SELECT 1 FROM enemies WHERE id = p_source_id);
    WHEN 'historic_event' THEN RETURN EXISTS (SELECT 1 FROM historic_events WHERE id = p_source_id);
    WHEN 'info_box'       THEN RETURN EXISTS (SELECT 1 FROM info_boxes WHERE id = p_source_id);
    WHEN 'note'           THEN RETURN EXISTS (SELECT 1 FROM notes WHERE id = p_source_id);
    WHEN 'person'         THEN RETURN EXISTS (SELECT 1 FROM people WHERE id = p_source_id);
    WHEN 'quest'          THEN RETURN EXISTS (SELECT 1 FROM quests WHERE id = p_source_id);
    WHEN 'rule'           THEN RETURN EXISTS (SELECT 1 FROM rules WHERE id = p_source_id);
    ELSE RETURN FALSE;
  END CASE;
END;
$$;

CREATE TRIGGER people_mentions
  AFTER INSERT OR UPDATE OR DELETE ON people
  FOR EACH ROW EXECUTE FUNCTION rebuild_mentions('person', 'combat_stats');

-- People created from enemies before this migration.
INSERT INTO mentions (source_type, source_id, field, entity_type, entity_id)
SELECT DISTINCT 'person', p.id, 'combat_stats', m[1], m[2]::UUID
FROM people p,
  regexp_matches(
    p.combat_stats::TEXT,
    '\]\(mention:(person|place|quest|note|enemy)/([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})\)',
    'g'
  ) AS m
WHERE p.combat_stats IS NOT NULL
ON CONFLICT ON CONSTRAINT mentions_unique DO NOTHING;

-- ============================================================================
-- VARIANTS OF DRAFT BASES
-- ============================================================================

CREATE FUNCTION enemies_check_published_base()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.status = 'published' AND NEW.parent_id IS NOT NULL
     AND EXISTS (SELECT 1 FROM enemies WHERE id = NEW.parent_id AND status = 'draft') THEN
    RAISE EXCEPTION 'Publish the base enemy before its variant'
      USING ERRCODE = '23514', HINT = 'The base of this variant is still a draft.';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER enemies_published_base
  BEFORE INSERT OR UPDATE OF status, parent_id ON enemies
  FOR EACH ROW EXECUTE FUNCTION enemies_check_published_base();

-- Same as 019, except that discarding a draft enemy first discards its draft
-- variants (the trigger above keeps published ones from existing).
CREATE OR REPLACE FUNCTION discard_draft(p_entity_type TEXT, p_entity_id UUID)
RETURNS VOID
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
  v_variants UUID[];
BEGIN
  IF NOT is_gm() THEN
    RAISE EXCEPTION 'Only a GM can discard drafts' USING ERRCODE = '42501';
  END IF;

  IF p_entity_type = 'enemy' AND EXISTS (SELECT 1 FROM enemies WHERE id = p_entity_id AND status = 'draft') THEN
    WITH gone AS (
      DELETE FROM enemies WHERE parent_id = p_entity_id AND status = 'draft' RETURNING id
    )
    SELECT array_agg(id) INTO v_variants FROM gone;
    DELETE FROM info_boxes WHERE entity_type = 'enemy' AND entity_id = ANY (COALESCE(v_variants, '{}'));
    DELETE FROM document_access WHERE entity_type = 'enemy' AND entity_id = ANY (COALESCE(v_variants, '{}'));
  END IF;

  CASE p_entity_type
    WHEN 'person' THEN DELETE FROM people WHERE id = p_entity_id AND status = 'draft';
    WHEN 'place'  THEN DELETE FROM places WHERE id = p_entity_id AND status = 'draft';
    WHEN 'quest'  THEN DELETE FROM quests WHERE id = p_entity_id AND status = 'draft';
    WHEN 'enemy'  THEN DELETE FROM enemies WHERE id = p_entity_id AND status = 'draft';
    ELSE RAISE EXCEPTION 'Unknown entity type %', p_entity_type USING ERRCODE = '22023';
  END CASE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'No draft % %', p_entity_type, p_entity_id USING ERRCODE = 'P0002';
  END IF;

  DELETE FROM info_boxes WHERE entity_type = p_entity_type AND entity_id = p_entity_id;
  DELETE FROM document_access WHERE entity_type = p_entity_type AND entity_id = p_entity_id;
END;
$$;
