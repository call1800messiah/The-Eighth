-- Enemy stat block fields for DSA 4 (the-eighth), revised after first use:
--
-- * added the eight base attributes (MU, KL, IN, CH, FF, GE, KO, KK), keyed
--   by their attribute short codes, so "NPC from enemy" copies them into
--   person_attributes;
-- * added Vor-/Nachteile, Talente and Ausrüstung as lists of short text
--   (stat sheets give them with values, e.g. "Schwimmen 12");
-- * removed GW, Verwundbarkeiten and Resistenzen.
--
-- No field is required (libs/stat-blocks ignores `optional`), so there are no
-- optional markers any more. Values of removed fields that enemies already
-- have are kept: the app shows them under "Sonstiges".
--
-- This replaces the whole schema. mcp/test/integration.sh seeds its test
-- database from the UPDATE below, so keep it a single statement.

UPDATE rules_config SET enemy_schema = $json$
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
$json$::JSONB
WHERE tenant = 'the-eighth';
