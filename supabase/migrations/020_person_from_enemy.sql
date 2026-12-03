-- "Create NPC from enemy" (#82): a person with attributes, feats, info boxes
-- and people.combat_stats, written in one transaction.
--
-- The caller (app or MCP server) splits the resolved stat block with
-- splitForPerson() from libs/stat-blocks and passes the parts. The person is
-- a copy: nothing links it to the enemy afterwards.
--
-- The assistant may now also write attributes and feats of its own draft
-- people (013 allowed only info boxes and relationships), so it can create
-- NPCs from enemies as drafts.

CREATE FUNCTION create_person_with_stats(
  p_name TEXT,
  p_combat_stats JSONB DEFAULT NULL,
  p_attributes JSONB DEFAULT '[]',   -- [{"type": "lep", "value": 30}, ...]
  p_feat_ids UUID[] DEFAULT '{}',
  p_infos JSONB DEFAULT '[]',        -- [{"content": "…"}], stored as info type note
  p_status entity_status DEFAULT 'published'
)
RETURNS UUID
LANGUAGE plpgsql
-- SECURITY INVOKER: the caller's RLS decides, so a player cannot create a
-- person they could not create by hand, and the assistant only drafts.
SET search_path = public, pg_temp
AS $$
DECLARE
  v_id UUID;
  v_unknown TEXT;
BEGIN
  IF btrim(COALESCE(p_name, '')) = '' THEN
    RAISE EXCEPTION 'A person needs a name' USING ERRCODE = '22023';
  END IF;

  SELECT a.type INTO v_unknown
  FROM jsonb_to_recordset(COALESCE(p_attributes, '[]')) AS a(type TEXT, value INTEGER)
  WHERE NOT EXISTS (SELECT 1 FROM allowed_attributes WHERE short_code = a.type)
  LIMIT 1;
  IF FOUND THEN
    RAISE EXCEPTION 'Unknown attribute %', v_unknown USING ERRCODE = '22023';
  END IF;

  INSERT INTO people (name, combat_stats, status, owner_id)
  VALUES (btrim(p_name), NULLIF(p_combat_stats, '{}'::JSONB), p_status, auth.uid())
  RETURNING id INTO v_id;

  INSERT INTO person_attributes (person_id, type, current, max)
  SELECT v_id, a.type, a.value, a.value
  FROM jsonb_to_recordset(COALESCE(p_attributes, '[]')) AS a(type TEXT, value INTEGER);

  INSERT INTO person_feats (person_id, rule_id)
  SELECT DISTINCT v_id, f FROM unnest(COALESCE(p_feat_ids, '{}')) AS f;

  INSERT INTO info_boxes (type, content, entity_type, entity_id, owner_id)
  SELECT 'note', i.content, 'person', v_id, auth.uid()
  FROM jsonb_to_recordset(COALESCE(p_infos, '[]')) AS i(content TEXT)
  WHERE btrim(COALESCE(i.content, '')) <> '';

  RETURN v_id;
END;
$$;

REVOKE ALL ON FUNCTION create_person_with_stats(TEXT, JSONB, JSONB, UUID[], JSONB, entity_status) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION create_person_with_stats(TEXT, JSONB, JSONB, UUID[], JSONB, entity_status) TO authenticated;

-- ============================================================================
-- THE ASSISTANT: ATTRIBUTES AND FEATS OF ITS OWN DRAFTS
-- ============================================================================

-- Replaces 013's blanket denial on these two tables with the same own-draft
-- rule info boxes and relationships have.
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['person_attributes', 'person_feats'] LOOP
    EXECUTE format('DROP POLICY %I ON %I', t || '_assistant_no_insert', t);
    EXECUTE format('DROP POLICY %I ON %I', t || '_assistant_no_update', t);
    EXECUTE format('DROP POLICY %I ON %I', t || '_assistant_no_delete', t);

    EXECUTE format(
      'CREATE POLICY %I ON %I AS RESTRICTIVE FOR INSERT TO authenticated
         WITH CHECK ((SELECT NOT is_assistant()) OR is_own_draft(''person'', person_id))',
      t || '_assistant_insert', t);
    EXECUTE format(
      'CREATE POLICY %I ON %I AS RESTRICTIVE FOR UPDATE TO authenticated
         USING ((SELECT NOT is_assistant()) OR is_own_draft(''person'', person_id))
         WITH CHECK ((SELECT NOT is_assistant()) OR is_own_draft(''person'', person_id))',
      t || '_assistant_update', t);
    EXECUTE format(
      'CREATE POLICY %I ON %I AS RESTRICTIVE FOR DELETE TO authenticated
         USING ((SELECT NOT is_assistant()) OR is_own_draft(''person'', person_id))',
      t || '_assistant_delete', t);
  END LOOP;
END;
$$;
