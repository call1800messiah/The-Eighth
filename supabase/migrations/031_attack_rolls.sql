-- Attack, parry and damage rolls in combat (#84).
--
-- * roll_type gets 'attack' and 'parry'. The values are not used in this file,
--   so it also runs inside one transaction (psql -1).
-- * rolls remember which combatant rolled, which one was the target, the
--   confirmation roll of a crit or fumble, the hit location, and what became of
--   the damage (pending until a GM applies or rejects it, damage_applied is the
--   SP that went to LeP, TP minus RS as the GM confirmed it). Visibility of rolls does not change.
-- * rules_config.combat_roll_rules says which d20 results are a crit or a
--   fumble, how they are called, and whether they need a confirmation roll.

ALTER TYPE roll_type ADD VALUE IF NOT EXISTS 'attack';
ALTER TYPE roll_type ADD VALUE IF NOT EXISTS 'parry';

ALTER TABLE rolls
  ADD COLUMN combatant_id UUID REFERENCES combatants(id) ON DELETE SET NULL,
  ADD COLUMN confirmation INTEGER,
  ADD COLUMN hit_location TEXT,
  ADD COLUMN target_combatant_id UUID REFERENCES combatants(id) ON DELETE SET NULL,
  ADD COLUMN damage_status TEXT
    CONSTRAINT rolls_damage_status_check CHECK (damage_status IN ('pending', 'applied', 'rejected')),
  ADD COLUMN damage_applied INTEGER;

CREATE INDEX idx_rolls_damage_pending ON rolls(damage_status) WHERE damage_status = 'pending';
CREATE INDEX idx_rolls_combatant ON rolls(combatant_id);
CREATE INDEX idx_rolls_target_combatant ON rolls(target_combatant_id);

-- One crit or fumble rule: values is a non-empty array of integers 1-20, label
-- a string, confirm a boolean, parryLabel (optional) a string.
CREATE FUNCTION combat_roll_rule_valid(rule JSONB) RETURNS BOOLEAN
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT COALESCE(
    jsonb_typeof(rule) = 'object'
    AND jsonb_typeof(rule -> 'values') = 'array'
    AND jsonb_array_length(rule -> 'values') > 0
    AND NOT EXISTS (
      SELECT 1 FROM jsonb_array_elements(rule -> 'values') v
      WHERE CASE WHEN jsonb_typeof(v) = 'number'
          THEN (v #>> '{}')::NUMERIC <> trunc((v #>> '{}')::NUMERIC)
            OR (v #>> '{}')::NUMERIC NOT BETWEEN 1 AND 20
          ELSE TRUE END
    )
    AND jsonb_typeof(rule -> 'label') = 'string'
    AND jsonb_typeof(rule -> 'confirm') = 'boolean'
    AND (NOT rule ? 'parryLabel' OR jsonb_typeof(rule -> 'parryLabel') = 'string'),
    FALSE
  );
$$;

ALTER TABLE rules_config
  ADD COLUMN combat_roll_rules JSONB NOT NULL
    DEFAULT '{"critical": {"values": [1], "label": "Glücklicher Angriff", "parryLabel": "Glückliche Parade", "confirm": true}, "fumble": {"values": [20], "label": "Patzer", "confirm": true}}'
    CONSTRAINT rules_config_combat_roll_rules_check CHECK (
      jsonb_typeof(combat_roll_rules) = 'object'
      AND combat_roll_rule_valid(combat_roll_rules -> 'critical')
      AND combat_roll_rule_valid(combat_roll_rules -> 'fumble')
    );

COMMENT ON TABLE rolls IS 'Dice roll log: attribute, skill, attack, parry and damage rolls with their results. owner_id is who rolled, created_at when.';
COMMENT ON COLUMN rolls.type IS 'attribute: attribute + roll; skill / skill5: attributes[3] + rolls[3] + skill_points; attack / parry: attribute (AT/PA value) + roll, modifier is the Erschwernis; damage / dice: dice_rolls[] + dice_type (for weapon damage a TP expression such as 1W6+7). name is the skill, attribute or weapon.';
COMMENT ON COLUMN rolls.modifier IS 'attack/parry: Erschwernis, positive is harder; damage: TP bonus, positive is more.';
COMMENT ON COLUMN rolls.combatant_id IS 'The combatant that rolled (attack, parry, damage); null for other rolls and after the combatant was removed.';
COMMENT ON COLUMN rolls.confirmation IS 'The d20 confirmation roll after a crit or fumble, when rules_config.combat_roll_rules asks for one.';
COMMENT ON COLUMN rolls.hit_location IS 'Attack rolls: the hit zone rolled after a successful attack (zone names from the tenant''s rules.json hitLocations); null otherwise.';
COMMENT ON COLUMN rolls.target_combatant_id IS 'The combatant a damage roll was aimed at; null if none was chosen and after the combatant was removed.';
COMMENT ON COLUMN rolls.damage_status IS 'Damage rolls aimed at a target: pending until a GM decides, then applied (damage_applied SP were taken off) or rejected. Null for rolls without damage to apply.';
COMMENT ON COLUMN rolls.damage_applied IS 'The SP the GM took off the target''s LeP (TP minus RS, as confirmed) when damage_status is applied.';
COMMENT ON COLUMN rules_config.combat_roll_rules IS 'Crit and fumble rules for attack and parry rolls: {critical, fumble}, each {values: d20 results 1-20, label, confirm: needs a confirmation roll}; critical may also carry parryLabel, the name for a crit on a parry.';
