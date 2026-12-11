# Attack, parry and damage rolls; weapons for PCs (#84)

## Intent

Attack, parry and damage rolls still happen at the table, outside the app,
even though the combat tracker now knows every combatant's stat block (#82,
#83). PCs have no weapons stored at all. This feature moves those rolls into
the combat tracker for enemies, NPCs and PCs alike, and lets a damage roll
reach the target's LE without anyone doing the arithmetic by hand, with the GM
confirming every change to LE.

`the-eighth` (DSA 4 rules) is the campaign this is built for; `tde5` must keep
working (it has no enemy schema, so it simply shows no attacks).

## Goals

1. PCs and NPCs can have attacks. A player edits the attacks of their own PC;
   GMs edit everyone's.
2. Every combatant with attacks can roll attack, parry and damage from the
   combat tracker. Every roll is logged in `rolls`.
3. Critical successes and fumbles are detected from a per-game-system rule and
   offer a confirmation roll. The app names the result; the GM handles the
   effect.
4. If the game system has hit zones, a hit also rolls a zone.
5. A damage roll can be sent against a target. The GM confirms or rejects it
   live; on confirm, RS is deducted and the rest comes off LE.

## Non-goals

- Calculating AT/PA/TP from base values, skills and weapon modifiers. v1
  stores the final values per weapon, as the character sheet lists them
  (e.g. Wächterdreizack AT 21 / PA 16 / TP 1W6+7).
- Maneuvers (Finte, Wuchtschlag) as modifier presets. A free modifier per roll
  covers them for now.
- Applying crit/fumble effects automatically (doubled TP, Patzertabelle).
- Changing who sees rolls (see *Decisions*).
- Hit-zone armor (zonal RS) or wounds.

## Anti-goals

- A second data shape for attacks. PCs, NPCs and enemies all use the
  `attacks` group of `rules_config.enemy_schema`; one roll component reads it.
- LE changing without a GM having confirmed it.
- Slowing the table down: rolling an attack must be one or two clicks from the
  combatant card.

## Decisions (from the conversation)

- **Roll visibility stays as it is.** `rolls_select_policy` already shows a
  player only their own rolls and the GM all rolls. Enemy rolls are made by
  the GM, so players never see them. The issue's `hidden` column, the reveal
  action and its RLS test are dropped.
- **Damage requests (option B).** A player who rolls damage picks a target and
  sends it; the GM gets a live prompt in the combat view and confirms or
  rejects it. The GM's own damage rolls go through the same confirm step,
  shown to the GM directly instead of waiting.
- **The pending request lives on the roll (approach 1).** No separate table.

## Approaches considered (pending damage)

1. **Columns on `rolls` (chosen).** The damage roll carries its target and a
   status. Existing RLS already fits: players insert their own rolls, the GM
   reads and updates all rolls, the player sees the outcome on their own roll.
   One row per thing that happened, and the log shows whether a hit landed.
2. **A `damage_requests` table.** Cleaner separation of the roll log from
   damage handling, but a second table that mirrors what the roll holds, with
   its own policies, publication entry and tests. Rejected as duplication.

## Design

### 1. Attacks for people (PR 1)

- Data: `people.combat_stats.attacks`, exactly the `attacks` group of the
  tenant's `enemy_schema` (`name`, `kind`, `at`, `pa`, `tp`, `notes`, items
  keyed by `id`). Validated with `validateStats` from `@the-eighth/stat-blocks`
  before saving.
- UI: on the person "Werte" tab, the "Kampfwerte" box gets an edit action
  (shown when `isOwnerOrCan('editStats')`, same rule as attributes). It opens
  a popover with `app-stat-fields` limited to the `attacks` group. The box is
  shown even when `combat_stats` is empty, so a PC can get its first weapon.
- Saving writes only the `attacks` key into `combat_stats` (other keys, e.g.
  an NPC's GS or special rules, are kept). RLS needs no change: players may
  already update their own `people` row.
- No INI per weapon in v1: the schema has no such field and initiative is
  rolled per combatant. *(Builder's note: the issue lists INI; it is left out
  because it would be a schema change with nothing using it yet.)*

### 2. Rolls in combat (PR 2)

**Where.** The combatant card gets a sword button, visible when the combatant
has attacks (`combatant.stats.attacks` for library enemies,
`person.combatStats.attacks` for people) and the user may roll for it: GMs for
every combatant, players for combatants whose person they own. It opens a
popover listing the attacks; each row has *AT*, *PA* and *TP* buttons. There
are two modifier fields: *Erschwernis* for AT/PA (positive = harder, as in the
rest of the app) and *TP ±* for damage (positive = more damage). *(Claude's
call: one shared field would carry a Finte's +4 into the next damage roll.)*
`rolls.modifier` holds whichever applied to that roll; its column comment says
so per type.

**Attack / parry.** 1W20 against the value ± modifier; success if
`roll <= value - modifier`, except that a roll in `critical.values` always
succeeds and a roll in `fumble.values` always fails, whatever the value
(DSA 4: a 1 always hits, a 20 always misses). *(Claude's call, per the DSA 4
rules.)* An unconfirmed fumble is a plain miss; an unconfirmed critical is a
plain success. The result line shows the roll, the target number,
success/failure and, if applicable, the rule name (below). On a successful
attack with hit zones configured, a 1W20 zone roll is shown with the zone name
from `rules.json` `hitLocations` (an empty or missing map means no zones).

**Crits and fumbles.** New column `rules_config.combat_roll_rules JSONB`,
default (DSA 4):

```json
{
  "critical": { "values": [1],  "label": "Glücklicher Angriff", "parryLabel": "Glückliche Parade", "confirm": true },
  "fumble":   { "values": [20], "label": "Patzer", "confirm": true }
}
```

A roll in `values` flags the result; with `confirm: true` the result offers a
*Bestätigen* button that rolls 1W20 again against the same target number.
A critical is confirmed if the confirmation succeeds, a fumble if it fails.
The app shows "Glücklicher Angriff bestätigt" / "Patzer bestätigt" (or "nicht
bestätigt") and nothing else. A CHECK constraint keeps the shape; the app reads
it through `EnemySchemaService` like `health_thresholds`, falling back to the
default if absent.

**Damage.** Rolls the weapon's TP expression (`parseDice` / `rollDice` from
`@the-eighth/stat-blocks`) plus the modifier. Then *Ziel wählen* lists the
running session's other active combatants that have an LE row (a combatant
without one cannot take damage and is left out, *Claude's call*); picking one
sends the request
(section 3). Rolling without a target is allowed and just logs.

**Logging.** Migration 031:

- `roll_type` gets `attack` and `parry`.
- `rolls` gets:
  - `combatant_id UUID REFERENCES combatants(id) ON DELETE SET NULL`: who rolled.
  - `confirmation INTEGER`: the confirmation d20, set by an update of the same
    row when rolled.
  - `hit_location TEXT`: the zone name, for attacks.
  - `target_combatant_id UUID REFERENCES combatants(id) ON DELETE SET NULL`.
  - `damage_status TEXT CHECK (damage_status IN ('pending','applied','rejected'))`,
    null for rolls that are not requests.
  - `damage_applied INTEGER`: the SP that came off LE, set on apply.
- An attack/parry stores `type`, `name` (weapon), `attribute` (AT or PA
  value), `modifier`, `roll`, `combatant_id`. Damage stores `type = 'damage'`,
  `name`, `dice_rolls`, `dice_type` (the TP expression text, e.g. `1W6+7`),
  `modifier`, `combatant_id`.
- `DiceRollerService` gets `rollAttack`, `rollParry`, `rollWeaponDamage`
  returning the stored row's id and result; `transformRolls` and the
  recent-rolls list learn the new types.
- `COMMENT ON COLUMN` for each new column (the assistant reads `rolls`).

### 3. Damage requests (PR 3)

**Sending.** Choosing a target updates the damage roll with
`target_combatant_id` and `damage_status = 'pending'`. The player's popover
shows "Wartet auf SL", then "Angewendet: 7 SP" or "Abgelehnt" via realtime on
their own roll.

**GM prompt.** The combat overview, for GMs only, watches `rolls` where
`damage_status = 'pending'` and the target is in the running session
(`triggerTables: ['rolls']`). Each request shows as a prompt stacked above the
combatant list:

```
Katun → Ork 2: 12 TP (1W6+7)   RS 3   → [ 9 ] SP   [Bestätigen] [Ablehnen]
```

The SP field is prefilled with `max(0, TP - RS)` and editable, so the GM can
account for a crit, a Wuchtschlag or zone armor without the app knowing those
rules. RS is read from the target: `stats.rs` for library enemies,
`person_attributes` `rs` for people, else `combat_stats.rs`, else 0 (free-text
combatants have no RS).

**Applying.** `apply_damage(p_roll_id UUID, p_damage INTEGER)`, GM-only
(`is_gm()` check, SECURITY INVOKER), one transaction:

1. Lock the roll; refuse unless `damage_status = 'pending'`. If the target
   was deleted or has no LE row, refuse with a clear error; the prompt then
   offers only *Ablehnen*, so no request stays stuck.
2. Subtract `p_damage` (>= 0) from LE `current`: `person_attributes` for a
   person combatant (migration 030's trigger then updates the combatant copy),
   `combatant_attributes` otherwise. LE may go below 0, matching the rules.
3. Set `damage_status = 'applied'`, `damage_applied = p_damage`.

*Ablehnen* sets `damage_status = 'rejected'` with a plain update (the GM may
update any roll). The GM's own damage roll against a target goes straight to
the same prompt.

**Tests.** `supabase/tests/`: a player cannot call `apply_damage`; the GM can,
and LE drops on the right table; a second apply of the same roll is refused;
a person combatant's copy follows.

## Constraints

- Single campaign model: "running session" is the active `combat_sessions` row
  the overview already uses. Multi-campaign would need the session to be
  scoped per campaign; nothing here adds to that.
- New migration only (031); never edit applied ones. Apply locally by hand
  (see memory) and add to the CLAUDE.md migration list.
- The DB tests run in Docker (`postgres:16`).
- The suite must stay green; specs use `src/app/testing/supabase-test-helpers.ts`.

## Left to the builder

- Popover layout and icons; how the result line looks.
- Whether the modifier field persists between rolls within one popover.
- How the GM prompt behaves with many pending requests (stack, oldest first is
  fine).
- Exact CHECK constraint for `combat_roll_rules`.
