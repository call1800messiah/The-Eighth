-- Tenant rows are seeded after migrations on a fresh install or db:reset.
-- Keep the default and the repair of previously unseeded rows identical.
CREATE FUNCTION the_eighth_enemy_schema() RETURNS JSONB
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
    { "key": "traits", "label": "Vor-/Nachteile", "type": "tags" },
    { "key": "feats", "label": "Sonderfertigkeiten", "type": "rule_refs", "category": "feat" },
    { "key": "skills", "label": "Talente", "type": "tags" },
    { "key": "equipment", "label": "Ausrüstung", "type": "tags" },
    { "key": "special", "label": "Besonderheiten", "type": "markdown" },
    { "key": "source", "label": "Quelle", "type": "text" }
  ]
}
$json$::JSONB;
$$;

-- Only the importer and database migrations need the seed function.
REVOKE ALL ON FUNCTION the_eighth_enemy_schema() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION the_eighth_enemy_schema() TO service_role;

CREATE FUNCTION seed_enemy_schema() RETURNS TRIGGER
LANGUAGE plpgsql SET search_path = public, pg_temp
AS $$
BEGIN
  NEW.enemy_schema := the_eighth_enemy_schema();
  RETURN NEW;
END;
$$;

CREATE TRIGGER rules_config_seed_enemy_schema
  BEFORE INSERT ON rules_config
  FOR EACH ROW WHEN (NEW.tenant = 'the-eighth' AND NEW.enemy_schema IS NULL)
  EXECUTE FUNCTION seed_enemy_schema();

UPDATE rules_config SET enemy_schema = the_eighth_enemy_schema()
WHERE tenant = 'the-eighth' AND enemy_schema IS NULL;
