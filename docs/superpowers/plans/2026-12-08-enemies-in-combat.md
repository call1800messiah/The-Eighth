# Enemies in Combat Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The GM adds N numbered instances of a library enemy to the combat tracker in one step, can expand and edit each instance's stat block, and players see a rough health state instead of numbers.

**Architecture:** One migration adds `combatants.enemy_id`/`stats` and `rules_config.health_thresholds`, plus `add_enemy_combatants()`, which writes a group atomically. A second migration adds triggers that keep a person combatant's pool attributes copied into `combatant_attributes`. The app resolves stats and rolls INI with `@the-eighth/stat-blocks`, computes token positions with pure geometry, and works out health states client-side.

**Tech Stack:** Angular 22, Supabase (PostgreSQL, plpgsql, RLS), Jasmine/Karma, `libs/stat-blocks`.

**Spec:** `docs/superpowers/specs/2026-12-08-enemies-in-combat-design.md`

## Global Constraints

- Hiding from players happens in the UI only; no RLS changes on `combatants` / `combatant_attributes` / `person_attributes`.
- Pool attributes are exactly `lep`, `aup`, `asp`, `kep` (one exported constant in the app, one literal array in SQL).
- `rules_config.health_thresholds` defaults to `[75, 50, 25]`.
- Health labels, in order: "kaum verletzt", "verletzt", "schwer verletzt", "kritisch", "kampfunfähig".
- Instance names: `"<enemy name> <n>"`, n continuing from the highest existing number in the session.
- Picker lists published enemies only; INI not rolled → 0.
- GM checks read the role at call time or from `user$`, never a constructor copy of `auth.user` (#92).
- New migrations: never edit an applied one; add `COMMENT ON COLUMN` for every new column (Claude's `describe`).
- LF line endings. Commit after every task; message ends with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- DB tests run in Docker (`postgres:16`) via `bash supabase/tests/run.sh` (see memory: no local Postgres).

## Review Focus

1. **Enemy names with regex characters** ("Ork (Hauptmann)", "Krieger+1"): numbering must still continue. Test in Task 1.
2. **Enemy without `lep` or with `max = 0`**: the add still works with no attribute rows, and no health state is shown (no division by zero). Tests in Tasks 1 and 3.
3. **Missing or invalid `ini` with "INI würfeln" on**: initiative 0, no error. Test in Task 5.
4. **Map crowded around the centre, or group larger than the free block**: positions skip occupied cells and stay inside the map. Test in Task 3.
5. **GM role arriving after the combatant component is created**: the expand toggle and "Werte bearbeiten" appear once `isGM` arrives. Test in Tasks 6 and 7.

---

### Task 1: Migration 029 — columns, thresholds, `add_enemy_combatants()`

**Files:**
- Create: `supabase/migrations/029_enemies_in_combat.sql`
- Create: `supabase/tests/029_enemies_in_combat.test.sql`
- Modify: `CLAUDE.md` (Database Schema list: add `029`)

**Interfaces:**
- Produces: columns `combatants.enemy_id UUID REFERENCES enemies(id) ON DELETE SET NULL`, `combatants.stats JSONB CHECK (jsonb_typeof(stats) = 'object')`, `rules_config.health_thresholds JSONB NOT NULL DEFAULT '[75, 50, 25]'`.
- Produces: `add_enemy_combatants(p_session_id UUID, p_enemy_id UUID, p_name TEXT, p_stats JSONB, p_attributes JSONB, p_initiatives INT[], p_positions JSONB DEFAULT NULL) RETURNS SETOF UUID`. `p_attributes` is `[{"type","current","max"}]`, applied to every instance. The ids come back in instance order.

- [ ] **Step 1: Write the failing DB test** in the style of `020_person_from_enemy.test.sql` (`\set gm/p1`, `BEGIN … ROLLBACK`, `test.login`, `test.eq`). Set up a combat session, a published enemy and a `combat_maps` row. Assertions:
  - The GM adds 3 of "Mholuren-Krieger" → names `Mholuren-Krieger 1..3`, each with `enemy_id`, `stats`, the given initiatives, and one `lep` row with `current = max = 30`.
  - Adding 2 more → `4`, `5`. After deleting `5` and renaming `2`, the next add → `5`.
  - The name `Ork (Hauptmann)` numbers `1` and then `2` (regex characters).
  - With `p_positions` → 3 `combat_tokens` rows at the given x/y. Without → none.
  - `p_attributes = '[]'` → combatants without attribute rows.
  - `test.login(:p1)` → the call raises `insufficient_privilege` and writes nothing.
  - `p_positions` length ≠ count → raises `invalid_parameter_value`, and no combatant is written (count before = count after).
  - An empty `p_initiatives` and more than 50 instances each raise `invalid_parameter_value`.
  - Deleting the enemy sets `combatants.enemy_id` to null.
  - `rules_config.health_thresholds` for the-eighth = `'[75, 50, 25]'::jsonb`.

- [ ] **Step 2: Run the test and check it fails**
  Run: `bash supabase/tests/run.sh` (in Docker `postgres:16`, as the memory note describes)
  Expected: FAIL in `029 enemies in combat`, because the function doesn't exist.

- [ ] **Step 3: Write the migration.** plpgsql, SECURITY INVOKER, `SET search_path = public`.
  - Raise `insufficient_privilege` unless `is_gm()`.
  - `PERFORM 1 FROM combat_sessions WHERE id = p_session_id FOR UPDATE`. Raise `invalid_parameter_value` if not found.
  - Next number:
    ```sql
    SELECT COALESCE(MAX(substring(name FROM length(p_name) + 2)::INT), 0) + 1
    FROM combatants
    WHERE combat_session_id = p_session_id
      AND left(name, length(p_name) + 1) = p_name || ' '
      AND substring(name FROM length(p_name) + 2) ~ '^\d+$'
    ```
    This uses a prefix comparison, not a regex built from the name, so regex characters in names are harmless.
  - Loop over `p_initiatives`: insert the combatant, the attribute rows (`jsonb_to_recordset`), and the token when `p_positions` is not null. `RETURN NEXT` the id.
  - Add `COMMENT ON COLUMN` for the three new columns and `COMMENT ON FUNCTION`.

- [ ] **Step 4: Run the tests and check they pass**
  Run: `bash supabase/tests/run.sh`
  Expected: every `ok`, no `FAIL`.

- [ ] **Step 5: Apply the migration to the local DB by hand** (`psql -f`, see memory). Add the `029` entry to the CLAUDE.md migration list. Commit.

### Task 2: Migration 030 — person pool attributes copied into the fight

**Files:**
- Create: `supabase/migrations/030_combatant_attribute_copy.sql`
- Create: `supabase/tests/030_combatant_attribute_copy.test.sql`
- Modify: `CLAUDE.md` (add `030`)

**Interfaces:**
- Produces: triggers `combatants_copy_person_pools` (AFTER INSERT on `combatants`) and `person_attributes_sync_combatants` (AFTER INSERT OR UPDATE OF current, max OR DELETE on `person_attributes`). Both call SECURITY DEFINER functions with `SET search_path = public`.

- [ ] **Step 1: Write the failing DB test.** Use a GM-owned NPC with `lep` 30/30, `mu` 12, and a player `p1` who can't read its attributes. Assertions:
  - `test.login(:p1)` inserts a combatant for the NPC → `combatant_attributes` has a `lep` row 30/30 and no `mu` row.
  - The GM updates the NPC's `lep` current to 12 → every combatant row of that person (in two sessions) shows 12/30.
  - Updating `mu` → no copy row is created.
  - Deleting the NPC's `lep` → the copies are gone.
  - Inserting `asp` for the NPC → a copy appears for existing combatants.
  - A generic combatant (`name`, no `person_id`) → no rows are added.

- [ ] **Step 2: Run it and check it fails**
  Run: `bash supabase/tests/run.sh`
  Expected: FAIL in `030`.

- [ ] **Step 3: Write the migration.** For pool types `ARRAY['lep','aup','asp','kep']`:
  - Insert trigger: `INSERT … SELECT FROM person_attributes WHERE person_id = NEW.person_id AND type = ANY(pools) ON CONFLICT (combatant_id, type) DO UPDATE`.
  - Sync trigger: upsert for every combatant with that `person_id`, or delete on DELETE.
  - Add `COMMENT ON FUNCTION` for both.

- [ ] **Step 4: Run it and check it passes**
  Run: `bash supabase/tests/run.sh`
  Expected: no `FAIL`.

- [ ] **Step 5: Apply locally, update CLAUDE.md, commit.**

### Task 3: Pure functions — dice roll, health state, placement

**Files:**
- Modify: `libs/stat-blocks/dice.ts`, `libs/stat-blocks/dice.spec.ts`
- Create: `src/app/combat/health.ts`, `src/app/combat/health.spec.ts`
- Modify: `src/app/combat/map/geometry.ts`, `src/app/combat/map/geometry.spec.ts`
- Run: `npm run sync-calendar` (copies the lib into `mcp/`)

**Interfaces:**
- Produces: `rollDice(expression: DiceExpression, random: () => number = Math.random): number` in `@the-eighth/stat-blocks`.
- Produces in `combat/health.ts`:
  - `POOL_ATTRIBUTES = ['lep', 'aup', 'asp', 'kep'] as const`
  - `type HealthState = 'fine' | 'hurt' | 'badly-hurt' | 'critical' | 'down'`
  - `HEALTH_LABELS: Record<HealthState, string>` (the labels from Global Constraints)
  - `healthState(current: number, max: number, thresholds: number[]): HealthState | null`
- Produces in `geometry.ts`: `placeAround(center: Point, count: number, grid: Grid, size: Size, occupied: Point[]): Point[]`.

- [ ] **Step 1: Write the failing specs**
  - `rollDice`:
    - `parseDice('16+1W6')` with `random = () => 0` → 17; with `() => 0.999` → 22.
    - `2W6+6` with `() => 0` → 8.
    - `1d20-2` with `() => 0` → -1.
    - A subtracted term (`10-1W6`) with `() => 0` → 9.
  - `healthState` with thresholds `[75, 50, 25]`:
    - (30, 30) → fine; (23, 30) → fine (76.7 %); (22, 30) → hurt (73.3 %).
    - (15, 30) → badly-hurt (exactly 50 %: a boundary belongs to the worse state).
    - (8, 30) → badly-hurt (26.7 %); (7, 30) → critical (23.3 %).
    - (0, 30) → down; (-3, 30) → down.
    - (5, 0) → null; NaN or null input → null.
  - `placeAround` (grid 70, offset 0, map 1600×1000, centre (800, 500)):
    - count 1 → `[{x: 805, y: 525}]`, the centre of the cell containing the centre point.
    - count 3 → three distinct cell centres, all within one cell row of the centre.
    - With that first cell in `occupied` → the result skips it.
    - count 40 on a 300×300 map → every point is inside the map. Duplicates are allowed only once every cell is full.
    - `grid.enabled = false` → points spaced by `grid.size`, not snapped.

- [ ] **Step 2: Run the specs and check they fail**
  Run: `ng test --watch=false --browsers=ChromeHeadless --include='**/{dice,health,geometry}.spec.ts'`
  Expected: FAIL, because the functions are undefined.

- [ ] **Step 3: Implement.**
  - `rollDice`: the modifier plus, for each term, `sign(count) × Σ |count| × (1 + floor(random() × sides))`.
  - `healthState`: `p = current / max × 100`. Use `current ≤ 0` → down, then `p > a`, `p > b`, `p > c`, else critical.
  - `placeAround`: spiral outward ring by ring from the centre cell. Skip cells whose centre is within half a cell of an occupied point, and cells outside the map. When nothing is left, fall back to repeating from the centre.

- [ ] **Step 4: Run the specs and check they pass** (same command). Run `npm run sync-calendar` and check that `cd mcp && npx tsc --noEmit` passes.

- [ ] **Step 5: Commit.**

### Task 4: CombatService — model, thresholds, LE fallback, `addEnemies()`

**Files:**
- Modify: `src/app/combat/models/combatant.ts`, `src/app/combat/services/combat.service.ts`, `src/app/combat/services/combat.service.spec.ts`

**Interfaces:**
- Consumes: `add_enemy_combatants` (Task 1); `rollDice`, `parseDice`, `POOL_ATTRIBUTES`, `placeAround` (Task 3); `CombatMapService.getMap()`, `getTokenPositions()`.
- Produces:
  - `Combatant` gains `enemyId?: string | null` and `stats?: Stats | null`.
  - `CombatService.getHealthThresholds(): Promise<number[]>`. It reads `rules_config.health_thresholds` for `environment.tenant` once and falls back to `[75, 50, 25]` on error.
  - `CombatService.addEnemies(enemy: Enemy, count: number, rollInitiative: boolean): Promise<boolean>`.
  - `CombatService.updateStats(combatantId: string, stats: Stats): Promise<boolean>`.

- [ ] **Step 1: Write the failing specs** (mock `ApiService` with the helpers in `src/app/testing/supabase-test-helpers.ts`):
  - `addEnemies` calls `rpc('add_enemy_combatants', …)` with:
    - `p_name` = enemy name and `p_stats` = `enemy.stats`;
    - `p_attributes` = `[{type:'lep',current:30,max:30},{type:'aup',current:28,max:28}]` for stats `{lep:30, aup:28, mu:12, rs:2}`;
    - `p_initiatives` of length `count`.
  - With `rollInitiative = false`, `p_initiatives` is all 0.
  - With a valid `ini: '16+1W6'` and rolling on, every initiative is between 17 and 22.
  - When the session has no map, `p_positions` is null. With a map, it is an array of `count` points.
  - An rpc error returns false.
  - `addCombatant(person)` no longer inserts into `combatant_attributes`.
  - `transformCombatants`: a person with `attributes: []` falls back to the row's `combatant_attributes`; a person with attributes keeps them.
  - The `stats` and `enemy_id` columns map to `stats` / `enemyId`.

- [ ] **Step 2: Run the specs and check they fail**
  Run: `ng test --watch=false --browsers=ChromeHeadless --include='**/combat.service.spec.ts'`

- [ ] **Step 3: Implement.**
  - Fix the fallback to `person?.attributes?.length ? person.attributes : attrs`.
  - Positions: `CombatMapService.getMap()` and `getTokenPositions()` with `take(1)`; centre = `size / 2`. To avoid a circular injection, inject `CombatMapService` lazily (it injects `CombatService`) or pass the map in from the picker. The builder chooses; the specs pin the behaviour only.

- [ ] **Step 4: Run the specs and check they pass.** Run `npx tsc --noEmit -p tsconfig.app.json`.

- [ ] **Step 5: Commit.**

### Task 5: Enemy picker

**Files:**
- Create: `src/app/combat/components/add-enemies/add-enemies.component.{ts,html,scss,spec.ts}`
- Modify: `src/app/combat/combat.module.ts`, `src/app/combat/components/overview/overview.component.{ts,html}`, `overview.component.spec.ts`

**Interfaces:**
- Consumes: `EnemyService.getEnemies()` (from `EnemiesModule`'s service, `providedIn: 'root'`); `EnemySchemaService.schema$`; `CombatService.addEnemies` (Task 4).
- Produces: `AddEnemiesComponent`, shown with `PopoverService.showPopover('Gegner hinzufügen', AddEnemiesComponent, {})`.

- [ ] **Step 1: Write the failing specs.**
  - The list shows published enemies only, grouped by category, with each variant after its base.
  - Searching "krie" filters by name, case-insensitive.
  - Quantity defaults to 1 and "INI würfeln" to checked.
  - Submit calls `addEnemies(enemy, 3, true)` and closes the popover on success.
  - On false it shows an error and stays open.
  - An enemy without `ini` with rolling on still submits (Review Focus 3; the service gives 0).
  - Overview: the button is shown only when the user is GM via `user$` **and** the schema is non-null. Emit a non-GM user first, then a GM, and expect the button to appear (Review Focus 5).

- [ ] **Step 2: Run the specs and check they fail**
  Run: `ng test --watch=false --browsers=ChromeHeadless --include='**/combat/components/{add-enemies,overview}/*.spec.ts'`

- [ ] **Step 3: Implement.** Use a reactive form and the existing `.form-group` styles. Base the layout on `add-person-as-combatant`.

- [ ] **Step 4: Run the specs and check they pass.** Run `tsc`.

- [ ] **Step 5: Commit.**

### Task 6: Combatant — GM stat block expand, player health state

**Files:**
- Modify: `src/app/combat/components/combatant/combatant.component.{ts,html,scss,spec.ts}`

**Interfaces:**
- Consumes: `healthState`, `HEALTH_LABELS` (Task 3); `CombatService.getHealthThresholds()` (Task 4); `EnemySchemaService.schema$`; `<app-stat-block [schema] [stats]>` (shared).
- Produces: nothing new for other tasks.

- [ ] **Step 1: Write the failing specs.**
  - GM with an enemy combatant that has `stats`: the expand toggle is visible, and clicking it renders `app-stat-block` with those stats.
  - For an NPC with `combatStats`, the stat block shows `combatStats`, and the person's attributes are shown the way `people/components/stats` does it.
  - A non-GM sees no toggle.
  - The toggle appears when `isGM` arrives after creation (Review Focus 5).
  - A non-GM viewer of an enemy with `lep` 7/30 sees the label "kritisch" and no `app-bar-attributes`.
  - A PC still shows the bar to everyone.
  - With `max = 0`, no health label is shown (Review Focus 2).
  - A GM sees the bar, not the label.

- [ ] **Step 2: Run the specs and check they fail**
  Run: `ng test --watch=false --browsers=ChromeHeadless --include='**/combatant/combatant.component.spec.ts'`

- [ ] **Step 3: Implement.**
  - The health indicator replaces the hidden bar: a small coloured dot plus the label, coloured with the tenant SCSS variables.
  - The expand works in both grid and list layouts.

- [ ] **Step 4: Run the specs and check they pass.** Run `tsc`.

- [ ] **Step 5: Commit.**

### Task 7: Editing one instance's stats

**Files:**
- Create: `src/app/combat/components/edit-combatant-stats/edit-combatant-stats.component.{ts,html,scss,spec.ts}`
- Modify: `src/app/combat/components/combatant-menu/combatant-menu.component.{ts,html,spec.ts}`, `combat.module.ts`

**Interfaces:**
- Consumes: `buildStatsForm`, `formToStats` (`enemies/services/stat-form.ts`); `EnemyService.getRuleChoices`; `CombatService.updateStats` (Task 4).
- Produces: `EditCombatantStatsComponent`, whose popover props are the `Combatant`.

- [ ] **Step 1: Write the failing specs.**
  - The menu shows "Werte bearbeiten" only for a GM (read at call time) and only when `combatant.stats` is set.
  - The edit form starts from `combatant.stats`.
  - Saving calls `updateStats(id, edited)` and never `EnemyService.store`.
  - Changing `lep` in the form does not call `updateCombatantAttribute`.

- [ ] **Step 2: Run the specs and check they fail**
  Run: `ng test --watch=false --browsers=ChromeHeadless --include='**/combat/components/{edit-combatant-stats,combatant-menu}/*.spec.ts'`

- [ ] **Step 3: Implement.** Reuse the field rendering from `enemies/components/edit-enemy` (extract a shared sub-component only if copying would exceed about 30 lines; the builder decides).

- [ ] **Step 4: Run the specs and check they pass.** Run `tsc`.

- [ ] **Step 5: Commit.**

### Task 8: Docs and full verification

**Files:**
- Modify: `CLAUDE.md` (a short *Enemies in combat* paragraph under Combat Map: the snapshot, `add_enemy_combatants()`, the copy triggers, UI-only hiding, the test count)

- [ ] **Step 1:** Run `npx tsc --noEmit -p tsconfig.app.json`. Expected: no output.
- [ ] **Step 2:** Run `ng test --watch=false --browsers=ChromeHeadless`. Expected: all green, with more passing than the 766 in CLAUDE.md.
- [ ] **Step 3:** Run `bash supabase/tests/run.sh`. Expected: no `FAIL`.
- [ ] **Step 4:** Run `cd mcp && npm test && bash test/integration.sh`. Expected: green (the lib sync and new columns must not break it).
- [ ] **Step 5:** Update CLAUDE.md (the paragraph and the test count). Commit.
