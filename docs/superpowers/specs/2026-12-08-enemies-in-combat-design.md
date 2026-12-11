# Enemies in combat (#83)

## Why

Generic enemies in the combat tracker are a name plus a hand-typed LE (always
30) and INI. During a fight the GM looks stats up on a separate sheet, and
players get no sense of how badly an opponent is hurt. The enemy library (#82)
now holds the stat blocks; this feature brings them into the tracker.

The issue text is the spec. This note records the decisions made on top of
it, including one that **replaces** part of the issue.

## Acceptance criteria (from the issue, as amended)

- The GM can add N instances of an enemy or variant in one step, with numbered
  names, LE/AU/AE filled, INI rolled and tokens placed when there's a map.
- Editing the template during a fight doesn't change existing combatants.
  Editing an instance doesn't change the template.
- The GM can expand the stat block of enemy and NPC combatants.
- Players see the health state of every combatant they can see, updated live.
  ~~…and can't read the exact values via the API (RLS test).~~ Dropped, see
  Decisions.
- Type check and tests pass.

## Goals / non-goals / anti-goals

- **Goals:** the acceptance criteria above:
  add N instances of an enemy or variant in one step (numbered names,
  LE/AU/AE filled, INI rolled, tokens placed on a map), a per-instance stat
  snapshot that the GM can edit, an expandable GM-only stat block for enemy
  and NPC combatants, and a rough health state for players.
- **Non-goals:** encounter presets (issue); hiding values from players at the
  API level (decision below); changing `person_attributes` visibility; MCP
  tools for combat.
- **Anti-goal:** the tracker showing players exact enemy or NPC numbers, or
  enemy stat blocks.

## Decisions

| Question | Decision | Why |
|---|---|---|
| Must players be unable to read exact values via the API? | **No. Hiding in the UI is enough.** No policy changes, no server-side bucket, no RLS test for it. | The GM's call (2026-12-08): players are not treated as attackers going around the UI. Today any signed-in user can already read and write `combatants` and `combatant_attributes` (migration 002), and that stays. |
| Where the snapshot lives | `combatants.stats JSONB` and `combatants.enemy_id`, as the issue says | With UI-only hiding, a separate GM-only table brings nothing. |
| How a group is written | One database function, `add_enemy_combatants()`, writes combatants, attributes and tokens in one transaction | All or nothing (no "Krieger 1–3" without LE), numbering continues correctly mid-fight, one round trip. Same pattern as `create_person_with_stats()` / `save_project()`. Rejected: the app inserting rows one by one, like `addCombatant()` does today (about 3 writes per instance, partial failures, numbering from whatever the client has loaded). |
| Where stats are resolved and INI rolled | In the app, with `@the-eighth/stat-blocks` (`mergeStats` is already applied in `Enemy.stats`; `parseDice` for INI). The function receives the results. | Keeps one implementation of variant merging and dice; no SQL copy to keep in sync. |
| How the health state is computed | In the app, from LE `current`/`max` the tracker already loads | Follows from UI-only hiding. |
| Health thresholds | `rules_config.health_thresholds`, default `[75, 50, 25]` (percent of max LE) | The issue. The DSA 4 LE-penalty preset (½, ⅓, ¼) is just another value of this column, set by migration if wanted. |
| Where players get an NPC's LE | From the NPC combatant's copy in `combatant_attributes`, kept in sync with `person_attributes` by database triggers | The GM's call (2026-12-08). Players cannot read an NPC's `person_attributes` (owner, GM, `document_access` only), and today's copy made by `addCombatant()` goes stale with the first hit, because the tracker writes damage to `person_attributes`. Rejected: opening `person_attributes` to everyone who can see the person (exposes every attribute and needs a UI audit); health state for enemies only. |

## Data model (migration 029)

- `combatants.enemy_id UUID REFERENCES enemies(id) ON DELETE SET NULL`: where
  the instance came from; provenance only, never read to compute anything.
  Deleting an enemy from the library must not fail because it fought once.
- `combatants.stats JSONB CHECK (jsonb_typeof(stats) = 'object')`, null for
  hand-typed combatants and people: the resolved stat block as it was when
  added, then edited per instance.
- `rules_config.health_thresholds JSONB NOT NULL DEFAULT '[75, 50, 25]'`:
  three strictly descending percentages, 0 < x < 100 (a CHECK; the app falls back to the default on anything else). Applies to every tenant.
- `COMMENT`s on the new columns (Claude already reads `combatants` and
  `rules_config` through `assistant_schema()`).
- No new table, so no new RLS, realtime publication or `triggerTables`
  entries: `combatants` is already watched.

### Person LE copy (triggers)

- **Pool attributes** are `lep`, `aup`, `asp`, `kep` (the same list the
  picker uses). Only these are copied for people; the copy exists for the
  health state, so it should not spread MU, KL, … further.
- `AFTER INSERT` on `combatants` with `person_id` set: copy the person's pool
  attributes into `combatant_attributes`. SECURITY DEFINER, because a player
  may add an NPC they cannot read the attributes of; it reads only that
  person's rows and writes only the new combatant's.
- `AFTER INSERT OR UPDATE OF current, max` on `person_attributes` for a pool
  type: upsert `current`/`max` into the `combatant_attributes` row of every
  combatant with that `person_id` (SECURITY DEFINER for the same reason).
  `AFTER DELETE` removes the matching copies. Any session, not just the
  active one: inactive sessions are history and a few extra rows cost
  nothing, and it avoids guessing which session counts.
- `CombatService.addCombatant()` stops copying attributes itself.
- `transformCombatants` keeps `person.attributes` when the viewer has them (GM,
  owner, shared) and falls back to the copy when it is empty, so the health
  state works for players. Today `person?.attributes || attrs` never falls
  back, because an empty array is truthy.
- Existing person combatants get their copy once: migration 030 ends by
  calling `backfill_person_pool_copies()` (SECURITY DEFINER, not executable by
  clients), which upserts the pools of every combatant with a `person_id`
  from `person_attributes`. It is a function, not a bare statement, so a
  test can run it again.

### `add_enemy_combatants()`

```
add_enemy_combatants(
  p_session_id UUID,
  p_enemy_id   UUID,
  p_name       TEXT,    -- the enemy's (or variant's) name, the base of the numbering
  p_stats      JSONB,   -- resolved stat block
  p_attributes JSONB,   -- [{type, current, max}], the same for every instance
  p_initiatives INT[],  -- one per instance; its length is the count
  p_positions  JSONB    -- null (no map) or one {x, y} per instance
) RETURNS SETOF UUID    -- the new combatant ids, in order
```

- GM-only: raises unless `is_gm()`. SECURITY INVOKER, so the existing
  policies still apply (tokens are GM-write).
- Locks the session row (`SELECT … FOR UPDATE` on `combat_sessions`) so two
  adds at once don't hand out the same number.
- Numbering: the highest `n` among names in the session matching
  `^<p_name> (\d+)$` (name regex-escaped), plus 1. New instances are
  `"<p_name> n"`, `"<p_name> n+1"`, … Renamed or removed instances don't
  matter: removing "Krieger 3" of 3 makes the next one 3 again, which is fine.
- Inserts one `combatants` row per instance (`active = true`, initiative from
  the array), the attribute rows for each, and a `combat_tokens` row per
  instance when `p_positions` is given.
- Validates array lengths (`p_positions` matches the count when present;
  count ≥ 1, ≤ 50).

## App

### Picker

- A new GM-only button in the combat top bar ("Gegner hinzufügen") opens a
  popover, like "Person als Kämpfer hinzufügen". Hidden when the game system
  has no enemy schema (tde5).
- Search by name; list grouped by category like the enemy library, variants
  indented under their base. **Published enemies only** (my call: drafts are
  unreviewed Claude output).
- Quantity (default 1) and "INI würfeln" (default on).
- On submit the app:
  1. takes `enemy.stats` (already resolved for variants);
  2. builds the attributes from the pool values in the stat block: `lep`,
     `aup`, `asp`, `kep` when present as numbers, `current = max`;
  3. rolls INI per instance with `parseDice` when the toggle is on and the
     stat block has a valid `ini` dice expression; otherwise initiative 0,
     as hand-added combatants get today (my call);
  4. if the session has a map, computes positions (below);
  5. calls `add_enemy_combatants()` with the session from
     `CombatService.ensureActiveSession()`.
- On error, the popover stays open with a message; nothing was written.

### Token placement

A new pure function in `combat/map/geometry.ts`: N cell centres around the
map's centre, snapped to the grid, filling a block row by row, skipping cells
whose centre already holds a token. With the grid switched off, it uses the
grid size as spacing without snapping. Unit-tested like the rest of the file.
Without a map row for the session, no positions are sent and the instances
show up in the staging row as any combatant without a token does.

### Stat block in the tracker (GM only)

- The `combatant` component gets an expand toggle, visible to GMs only, for
  combatants with something to show: `stats` (library enemies) or a person
  with `combatStats` or attributes.
- Expanded, it shows `<app-stat-block [schema] [stats]>` (shared component,
  compact). For a person it shows `combatStats` plus the person's attributes,
  the same way the person's "Werte" tab does.
- Works in both the list and the grid layout. Read the GM role at call time
  or from `user$`, not from a constructor snapshot (see #92).

### Editing one instance

The combatant menu (GM) gets "Werte bearbeiten" for combatants with `stats`:
a popover with the form generated by `shared/utils/stat-form.ts`
(`buildStatsForm` / `formToStats`), saving to `combatants.stats` only. It
never touches the enemy. It also doesn't change the attribute rows: LE/AU/AE
current and max are still edited through the bar as today (my call; keeps one
place for live values).

### Health state for players

- Non-GMs who don't see the numbers (the existing `viewHitPoints` / owner /
  `pc` condition in `combatant.component.html`) see a health state instead,
  for every combatant with an LE `current`/`max`: hand-typed and library
  enemies, and NPCs.
- Buckets, from `rules_config.health_thresholds` `[a, b, c]` and
  `p = current / max * 100`: `p > a`, `a ≥ p > b`, `b ≥ p > c`, `p ≤ c` but
  `current > 0`, and down (`current ≤ 0`). Pure function with specs.
- Proposed labels (German UI): "kaum verletzt", "verletzt", "schwer verletzt",
  "kritisch", "kampfunfähig"; shown as a small coloured indicator plus label.
- NPC values come from the synced copy (see *Person LE copy*).
- Updates live through the existing `combatants` watch (`combatant_attributes`
  is already one of its trigger tables).
- The thresholds are loaded once from `rules_config`, next to the enemy
  schema (`EnemySchemaService` or a sibling core service; builder's choice).

## Tests

- DB (`supabase/tests/`): `add_enemy_combatants()` numbering (fresh, continued,
  with a gap), a player is refused, a failure writes nothing, tokens are
  written only with positions. LE copy: a player adding an NPC gets the
  copy, a GM changing the NPC's LE updates it, non-pool attributes are not
  copied.
- Specs: bucket function, placement function, picker (attributes built, INI
  rolled or 0, positions only with a map), GM-only expand and edit (including
  the role arriving after creation), instance edit leaves the enemy alone.
- `npx tsc --noEmit -p tsconfig.app.json`, `ng test`, `bash supabase/tests/run.sh`.

## For the multi-campaign plan

- `rules_config.health_thresholds` moves to `game_systems` together with
  `enemy_schema` (enemy library design, PR 1).
- `add_enemy_combatants()` uses the single active combat session; with
  campaigns, the session and the enemy must belong to the selected campaign.

## Left to the builder

The visual layout of the picker, the expanded stat block and the health
indicator; component names; whether the thresholds are loaded by
`EnemySchemaService` or a new service.
