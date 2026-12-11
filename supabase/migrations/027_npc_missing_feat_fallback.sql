-- Resolve linked feats while creating the NPC, when their rules may already
-- be gone. Keep the old UUID-only parameter for existing callers.
BEGIN;

DROP FUNCTION create_person_with_stats(TEXT, JSONB, JSONB, UUID[], JSONB, entity_status);

CREATE FUNCTION create_person_with_stats(
  p_name TEXT,
  p_combat_stats JSONB DEFAULT NULL,
  p_attributes JSONB DEFAULT '[]',   -- [{"type": "lep", "value": 30}, ...]
  p_feat_ids UUID[] DEFAULT '{}',
  p_infos JSONB DEFAULT '[]',        -- [{"content": "…"}], stored as info type note
  p_status entity_status DEFAULT 'published',
  p_feat_refs JSONB DEFAULT '[]'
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
  v_ref RECORD;
  v_rule_id UUID;
  v_linked BOOLEAN;
  v_combat_stats JSONB := COALESCE(p_combat_stats, '{}');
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

  FOR v_ref IN
    SELECT * FROM jsonb_to_recordset(COALESCE(p_feat_refs, '[]')) AS ref(field TEXT, rule_id TEXT, name TEXT)
  LOOP
    -- A regular expression instead of pg_input_is_valid(), which needs PostgreSQL 16.
    v_rule_id := CASE
      WHEN v_ref.rule_id ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      THEN v_ref.rule_id::UUID
    END;
    BEGIN
      INSERT INTO person_feats (person_id, rule_id)
      SELECT v_id, id FROM rules WHERE id = v_rule_id AND category = 'feat'
      ON CONFLICT DO NOTHING;
      v_linked := FOUND OR EXISTS (
        SELECT 1 FROM person_feats WHERE person_id = v_id AND rule_id = v_rule_id
      );
    EXCEPTION WHEN foreign_key_violation THEN
      -- A rule can be deleted after the SELECT and before the FK check.
      v_linked := false;
    END;
    IF NOT v_linked THEN
      v_combat_stats := jsonb_set(v_combat_stats, ARRAY[v_ref.field],
        COALESCE(v_combat_stats -> v_ref.field, '[]'::JSONB)
          || jsonb_build_array(jsonb_build_object('name', v_ref.name)));
    END IF;
  END LOOP;

  IF v_combat_stats IS DISTINCT FROM COALESCE(p_combat_stats, '{}') THEN
    UPDATE people SET combat_stats = v_combat_stats WHERE id = v_id;
  END IF;

  INSERT INTO info_boxes (type, content, entity_type, entity_id, owner_id)
  SELECT 'note', i.content, 'person', v_id, auth.uid()
  FROM jsonb_to_recordset(COALESCE(p_infos, '[]')) AS i(content TEXT)
  WHERE btrim(COALESCE(i.content, '')) <> '';

  RETURN v_id;
END;
$$;

REVOKE ALL ON FUNCTION create_person_with_stats(TEXT, JSONB, JSONB, UUID[], JSONB, entity_status, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION create_person_with_stats(TEXT, JSONB, JSONB, UUID[], JSONB, entity_status, JSONB) TO authenticated;

COMMIT;
