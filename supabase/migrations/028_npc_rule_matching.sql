-- "Create NPC from enemy" maps Talente and Vor-/Nachteile to rules, like
-- Sonderfertigkeiten (#82).
--
-- * A tags field can name rule categories (`categories`). The DSA 4 schema
--   matches Talente against skills and Vor-/Nachteile against advantages,
--   then disadvantages.
-- * create_person_with_stats() takes p_rule_names: entries to match to a rule
--   by name, ignoring case. "Schwimmen 6" is tried whole first, then as
--   "Schwimmen" with the value 6 (a skill's value, an advantage's level).
--   A skill needs a value. Whatever matches no rule goes back into
--   combat_stats[field] unchanged, as with feats whose rule is gone (027).
--   Name-only Sonderfertigkeiten are matched the same way.
-- * The assistant may write the skills, advantages, disadvantages, spells,
--   cantrips and liturgies of its own draft people (020 opened attributes
--   and feats), so Claude's NPC drafts get them too.

-- ============================================================================
-- SCHEMA
-- ============================================================================

CREATE OR REPLACE FUNCTION the_eighth_enemy_schema() RETURNS JSONB
LANGUAGE sql IMMUTABLE
AS $$
  SELECT $json$
{
  "fields": [
    { "key": "mu", "label": "MU", "type": "number" },
    { "key": "kl", "label": "KL", "type": "number" },
    { "key": "in", "label": "IN", "type": "number" },
    { "key": "ch", "label": "CH", "type": "number" },
    { "key": "ff", "label": "FF", "type": "number" },
    { "key": "ge", "label": "GE", "type": "number" },
    { "key": "ko", "label": "KO", "type": "number" },
    { "key": "kk", "label": "KK", "type": "number" },
    { "key": "ini", "label": "INI", "type": "dice" },
    { "key": "lep", "label": "LE", "type": "number" },
    { "key": "aup", "label": "AU", "type": "number" },
    { "key": "asp", "label": "AE", "type": "number" },
    { "key": "rs", "label": "RS", "type": "number" },
    { "key": "mr", "label": "MR", "type": "number" },
    { "key": "gs", "label": "GS", "type": "text" },
    { "key": "size", "label": "Größenklasse", "type": "text" },
    { "key": "attacks", "label": "Angriffe", "type": "group", "repeat": true, "fields": [
      { "key": "name", "label": "Name", "type": "text" },
      { "key": "kind", "label": "Art", "type": "enum", "values": ["nah", "fern"] },
      { "key": "at", "label": "AT", "type": "number" },
      { "key": "pa", "label": "PA", "type": "number" },
      { "key": "tp", "label": "TP", "type": "dice" },
      { "key": "notes", "label": "Anmerkungen", "type": "text" }
    ]},
    { "key": "traits", "label": "Vor-/Nachteile", "type": "tags", "categories": ["advantage", "disadvantage"] },
    { "key": "feats", "label": "Sonderfertigkeiten", "type": "rule_refs", "category": "feat" },
    { "key": "skills", "label": "Talente", "type": "tags", "categories": ["skill"] },
    { "key": "equipment", "label": "Ausrüstung", "type": "tags" },
    { "key": "special", "label": "Besonderheiten", "type": "markdown" },
    { "key": "source", "label": "Quelle", "type": "text" }
  ]
}
$json$::JSONB;
$$;

-- Existing schemas get the categories on those two fields only, so other
-- changes to the schema are kept.
UPDATE rules_config SET enemy_schema = jsonb_set(enemy_schema, '{fields}', (
  SELECT jsonb_agg(
    CASE
      WHEN f->>'type' = 'tags' AND f->>'key' = 'skills' THEN f || '{"categories": ["skill"]}'
      WHEN f->>'type' = 'tags' AND f->>'key' = 'traits' THEN f || '{"categories": ["advantage", "disadvantage"]}'
      ELSE f
    END ORDER BY i)
  FROM jsonb_array_elements(enemy_schema->'fields') WITH ORDINALITY AS e(f, i)
))
WHERE tenant = 'the-eighth' AND jsonb_typeof(enemy_schema->'fields') = 'array';

-- ============================================================================
-- THE ASSISTANT: CAPABILITIES OF ITS OWN DRAFTS
-- ============================================================================

-- Same as 020 for attributes and feats.
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY['person_skills', 'person_advantages', 'person_disadvantages',
                           'person_spells', 'person_cantrips', 'person_liturgies'] LOOP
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

-- ============================================================================
-- create_person_with_stats()
-- ============================================================================

DROP FUNCTION create_person_with_stats(TEXT, JSONB, JSONB, UUID[], JSONB, entity_status, JSONB);

CREATE FUNCTION create_person_with_stats(
  p_name TEXT,
  p_combat_stats JSONB DEFAULT NULL,
  p_attributes JSONB DEFAULT '[]',   -- [{"type": "lep", "value": 30}, ...]
  p_feat_ids UUID[] DEFAULT '{}',
  p_infos JSONB DEFAULT '[]',        -- [{"content": "…"}], stored as info type note
  p_status entity_status DEFAULT 'published',
  p_feat_refs JSONB DEFAULT '[]',    -- [{"field", "rule_id", "name"}]: linked feats
  p_rule_names JSONB DEFAULT '[]'    -- [{"field", "categories", "entry", "name", "value", "fallback"}]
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
  v_category TEXT;
  v_value INTEGER;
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

  -- Linked feats (027): the stored name is the fallback when the rule is gone.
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

  -- Entries matched to rules by name: the whole entry first, then the name
  -- without its trailing number, in the order of the given categories.
  FOR v_ref IN
    SELECT * FROM jsonb_to_recordset(COALESCE(p_rule_names, '[]'))
      AS ref(field TEXT, categories TEXT[], entry TEXT, name TEXT, value INTEGER, fallback JSONB)
  LOOP
    v_rule_id := NULL;
    v_value := NULL;
    SELECT r.id, r.category::TEXT INTO v_rule_id, v_category
    FROM rules r
    WHERE r.category::TEXT = ANY (v_ref.categories) AND lower(r.name) = lower(btrim(v_ref.entry))
    ORDER BY array_position(v_ref.categories, r.category::TEXT), r.id
    LIMIT 1;
    IF v_rule_id IS NULL AND v_ref.value IS NOT NULL THEN
      SELECT r.id, r.category::TEXT INTO v_rule_id, v_category
      FROM rules r
      WHERE r.category::TEXT = ANY (v_ref.categories) AND lower(r.name) = lower(btrim(v_ref.name))
      ORDER BY array_position(v_ref.categories, r.category::TEXT), r.id
      LIMIT 1;
      v_value := v_ref.value;
    END IF;

    v_linked := false;
    IF v_rule_id IS NOT NULL THEN
      BEGIN
        CASE v_category
          -- These hold a value, so a match without one stays in combat_stats.
          WHEN 'skill', 'spell', 'cantrip', 'liturgy' THEN
            IF v_value IS NOT NULL THEN
              EXECUTE format(
                'INSERT INTO %I (person_id, rule_id, value) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING',
                CASE v_category WHEN 'skill' THEN 'person_skills' WHEN 'spell' THEN 'person_spells'
                  WHEN 'cantrip' THEN 'person_cantrips' ELSE 'person_liturgies' END)
              USING v_id, v_rule_id, v_value;
              v_linked := true;
            END IF;
          WHEN 'feat', 'advantage', 'disadvantage' THEN
            EXECUTE format(
              'INSERT INTO %I (person_id, rule_id, level) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING',
              CASE v_category WHEN 'feat' THEN 'person_feats' WHEN 'advantage' THEN 'person_advantages'
                ELSE 'person_disadvantages' END)
            USING v_id, v_rule_id, v_value::TEXT;
            v_linked := true;
          ELSE
            NULL;
        END CASE;
      EXCEPTION WHEN foreign_key_violation THEN
        v_linked := false;
      END;
    END IF;

    IF NOT v_linked THEN
      v_combat_stats := jsonb_set(v_combat_stats, ARRAY[v_ref.field],
        COALESCE(v_combat_stats -> v_ref.field, '[]'::JSONB)
          || jsonb_build_array(COALESCE(v_ref.fallback, to_jsonb(v_ref.entry))));
    END IF;
  END LOOP;

  IF v_combat_stats IS DISTINCT FROM COALESCE(p_combat_stats, '{}') THEN
    UPDATE people SET combat_stats = NULLIF(v_combat_stats, '{}'::JSONB) WHERE id = v_id;
  END IF;

  INSERT INTO info_boxes (type, content, entity_type, entity_id, owner_id)
  SELECT 'note', i.content, 'person', v_id, auth.uid()
  FROM jsonb_to_recordset(COALESCE(p_infos, '[]')) AS i(content TEXT)
  WHERE btrim(COALESCE(i.content, '')) <> '';

  RETURN v_id;
END;
$$;

REVOKE ALL ON FUNCTION create_person_with_stats(TEXT, JSONB, JSONB, UUID[], JSONB, entity_status, JSONB, JSONB) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION create_person_with_stats(TEXT, JSONB, JSONB, UUID[], JSONB, entity_status, JSONB, JSONB) TO authenticated;
