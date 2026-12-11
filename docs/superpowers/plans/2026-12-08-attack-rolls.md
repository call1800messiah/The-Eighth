# Attack, Parry and Damage Rolls Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** PCs and NPCs get editable attacks; every combatant with attacks rolls AT, PA and TP from the combat tracker; damage rolls become requests that the GM confirms live before LE changes.

**Architecture:** Attacks are the `attacks` group of `rules_config.enemy_schema`, stored in `people.combat_stats` / `combatants.stats`. Roll logic is pure code in `src/app/combat/attack-rolls.ts`; rolls are stored in `rolls` with new columns (migration 031). A pending damage request is a `rolls` row with `damage_status = 'pending'`; the GM applies it through `apply_damage()` (migration 032).

**Tech Stack:** Angular 22 (NgModules, `standalone: false`), RxJS, Supabase (PostgREST, RLS, realtime), Jasmine/Karma, psql tests in `supabase/tests/`.

**Spec:** `docs/superpowers/specs/2026-12-08-attack-rolls-design.md`

## Global Constraints

- Roll visibility does not change: no `hidden` column, no reveal action, no change to `rolls_select_policy`.
- New migrations only: `031_attack_rolls.sql`, `032_apply_damage.sql`. Never edit an applied one.
- Success test: `roll <= value - modifier`; a roll in `critical.values` always succeeds, one in `fumble.values` always fails.
- Default `combat_roll_rules`: `{"critical": {"values": [1], "label": "Glücklicher Angriff", "parryLabel": "Glückliche Parade", "confirm": true}, "fumble": {"values": [20], "label": "Patzer", "confirm": true}}`.
- Two modifiers: *Erschwernis* for AT/PA (positive = harder), *TP ±* for damage (positive = more).
- `damage_status` is one of `pending`, `applied`, `rejected`, or null.
- Proposed SP = `max(0, TP - RS)`, editable by the GM.
- RS of a target: `combatant.stats.rs` → person attribute `rs` (`current`) → `person.combatStats.rs` → 0.
- Only combatants with an `lep` entry in `combatant.attributes` can be damage targets.
- UI copy is German; code and comments English.
- Every new `rolls` column and `rules_config.combat_roll_rules` get a `COMMENT ON COLUMN` (the assistant reads them).
- Specs use `src/app/testing/supabase-test-helpers.ts`; the Karma suite stays green. DB tests run in Docker `postgres:16` (`bash supabase/tests/run.sh`).
- Migrations are applied to the local DB by hand with `psql -f`.

## Review Focus

1. **An attack with AT ≤ modifier** (e.g. AT 3, Erschwernis +5): only a natural 1 can hit; everything else misses. Test in Task 3.
2. **A combatant whose `stats` has no `attacks` key, or `attacks: []`:** no sword button, no crash. Test in Task 5.
3. **Two pending requests for the same target, applied one after another:** both reduce LE; the second applies to the already lowered value. DB test in Task 6.
4. **GM applies a request after the target was removed from the fight** (FK set to null): `apply_damage` refuses and the prompt offers only *Ablehnen*. DB test in Task 6, UI test in Task 8.
5. **A player's own PC rolls damage against itself / a free-text combatant without LE:** the target list excludes combatants without `lep` and the roller itself. Test in Task 7.

---

## PR 1: Attacks for people

### Task 1: Edit a person's attacks

**Files:**
- Modify: `src/app/people/services/people.service.ts` (add method)
- Create: `src/app/people/components/edit-attacks/edit-attacks.component.{ts,html,scss,spec.ts}`
- Modify: `src/app/people/components/stats/stats.component.{ts,html,spec.ts}`
- Modify: `src/app/people/people.module.ts` (declare)
- Test: `src/app/people/services/people.service.spec.ts`

**Interfaces:**
- Produces: `PeopleService.updateAttacks(personId: string, current: Stats | null, attacks: StatValue[]): Promise<boolean>` — writes `combat_stats = { ...current, attacks }` (removes the key when `attacks` is empty).
- Produces: `EditAttacksComponent` (`app-edit-attacks`, `PopoverChild`, `props: Person`).
- Consumes: `buildStatsForm`, `formToStats`, `errorLabel`, `germanMessage` from `shared/utils/stat-form`; `validateStats` from `@the-eighth/stat-blocks`; `EnemySchemaService.getSchema()`.

- [ ] **Step 1: Write failing tests**
  - `people.service.spec.ts` › `updateAttacks keeps the other combat stats`: current `{ gs: '7', attacks: [] }`, attacks `[{ id: 'a', name: 'Dreizack', at: 21, pa: 16, tp: '1W6+7' }]` → `update` called with `{ combat_stats: { gs: '7', attacks: [ … ] } }` and `.eq('id', personId)`.
  - `updateAttacks with no attacks drops the key`: current `{ gs: '7', attacks: [x] }`, attacks `[]` → `{ combat_stats: { gs: '7' } }`.
  - `edit-attacks.component.spec.ts` › renders only the `attacks` group (no `mu` input) from a schema with `mu` and `attacks`; › save with `at: 'abc'` shows the validator error and does not call `updateAttacks`; › valid save calls `updateAttacks` and emits `dismissPopover`.
  - `stats.component.spec.ts` › the edit button shows for the owner and for a GM, not for another player; › the "Kampfwerte" box shows when `combatStats` is null but the schema has `attacks`.
- [ ] **Step 2:** Run `ng test --watch=false --browsers=ChromeHeadless --include='**/people/**/*.spec.ts'` — new tests FAIL.
- [ ] **Step 3: Implement.** `EditAttacksComponent` builds the form from `{ fields: schema.fields.filter(f => f.key === 'attacks') }` and validates the same reduced schema; template mirrors `edit-combatant-stats.component.html` (hint: "Endwerte je Waffe, wie auf dem Heldenbogen."). `StatsComponent.editAttacks()` opens it with `popover.showPopover('Angriffe ' + person.name, EditAttacksComponent, person)`, button shown when `isOwnerOrCan('editStats')`.
- [ ] **Step 4:** Run the same command — PASS. Run `npx tsc --noEmit -p tsconfig.app.json` — no errors.
- [ ] **Step 5: Commit** `Edit a person's attacks (#84)`.

---

## PR 2: Rolls in combat

### Task 2: Migration 031 — roll columns and crit rules

**Files:**
- Create: `supabase/migrations/031_attack_rolls.sql`
- Create: `supabase/tests/031_attack_rolls.test.sql`
- Modify: `src/types/supabase.ts` (add the columns by hand if regeneration is not available)

**Interfaces:**
- Produces (DB): `roll_type` values `attack`, `parry`; `rolls.combatant_id`, `rolls.confirmation INTEGER`, `rolls.hit_location TEXT`, `rolls.target_combatant_id`, `rolls.damage_status TEXT`, `rolls.damage_applied INTEGER`; `rules_config.combat_roll_rules JSONB NOT NULL DEFAULT <default above>` with a CHECK that `critical` and `fumble` are objects with a non-empty integer array `values` (1–20), a string `label`, and a boolean `confirm`.
- Both FKs `REFERENCES combatants(id) ON DELETE SET NULL`. Index on `rolls(damage_status) WHERE damage_status = 'pending'`.

- [ ] **Step 1: Write the failing DB test** (same header style as `030_…test.sql`):
  - player inserts an `attack` roll with `combatant_id` → ok; inserts `damage_status = 'maybe'` → `check_violation`.
  - deleting the combatant sets `combatant_id` and `target_combatant_id` to null on the roll.
  - `UPDATE rules_config SET combat_roll_rules = '{"critical": {"values": []}}'` → `check_violation`; the default row passes.
  - player sees only own rolls, GM sees all (unchanged visibility).
- [ ] **Step 2:** Run `bash supabase/tests/run.sh` in `postgres:16` — 031 FAILS.
- [ ] **Step 3: Write the migration** with `ALTER TYPE roll_type ADD VALUE` (outside a transaction block is not needed in PG 16 unless the value is used in the same transaction; keep inserts out of the migration), the columns, CHECK, index and comments. `rolls.modifier` comment: "attack/parry: Erschwernis, positive is harder; damage: TP bonus, positive is more."
- [ ] **Step 4:** Run the DB tests — PASS. Apply to the local DB: `psql … -f supabase/migrations/031_attack_rolls.sql`.
- [ ] **Step 5: Commit** `Roll columns and crit rules for combat rolls (#84)`.

### Task 3: Roll logic (pure)

**Files:**
- Create: `src/app/combat/attack-rolls.ts`, `src/app/combat/attack-rolls.spec.ts`
- Modify: `src/app/core/services/enemy-schema.service.ts` (+ spec)

**Interfaces:**
- Produces:
  ```ts
  export interface CritRule { values: number[]; label: string; parryLabel?: string; confirm: boolean; }
  export interface CombatRollRules { critical: CritRule; fumble: CritRule; }
  export const DEFAULT_COMBAT_ROLL_RULES: CombatRollRules;
  export function validCombatRollRules(value: unknown): CombatRollRules; // falls back to the default
  export type CheckKind = 'attack' | 'parry';
  export interface CheckResult { roll: number; target: number; success: boolean; special: 'critical' | 'fumble' | null; label: string | null; }
  export function checkResult(kind: CheckKind, roll: number, value: number, modifier: number, rules: CombatRollRules): CheckResult;
  export function confirmResult(result: CheckResult, confirmation: number, rules: CombatRollRules): { confirmed: boolean; label: string };
  export function attacksOf(combatant: Combatant): StatValue[];      // stats.attacks ?? person.combatStats.attacks ?? []
  export function armorOf(combatant: Combatant): number;             // RS order from Global Constraints
  export function proposedDamage(tp: number, rs: number): number;    // max(0, tp - rs)
  ```
- Produces: `EnemySchemaService.getCombatRollRules(): Promise<CombatRollRules>` (same `load()` read, `combat_roll_rules` added to the select).

- [ ] **Step 1: Write failing tests** in `attack-rolls.spec.ts`:
  - `checkResult('attack', 12, 21, 0, D)` → success, special null; `(… 20, 21, 0 …)` → success false, special `'fumble'`, label `'Patzer'`; `(… 1, 3, 5 …)` → success true, special `'critical'`, label `'Glücklicher Angriff'`; `(… 2, 3, 5 …)` → success false; `('parry', 1, 16, 0, D)` label `'Glückliche Parade'`.
  - `confirmResult` of a critical with confirmation ≤ target → `{ confirmed: true, label: 'Glücklicher Angriff bestätigt' }`; fumble with confirmation ≤ target → `{ confirmed: false, label: 'Patzer nicht bestätigt' }`.
  - `validCombatRollRules(null)` → default; `({ critical: { values: [] } })` → default.
  - `attacksOf` with `stats: {}` → `[]`; with `stats: null` and `person.combatStats.attacks` → those.
  - `armorOf`: `stats.rs = 3` → 3; person attribute `rs` current 2 → 2; only `combatStats.rs = 1` → 1; nothing → 0.
  - `proposedDamage(12, 3)` → 9; `(2, 3)` → 0.
  - `enemy-schema.service.spec.ts`: `getCombatRollRules` returns the stored rules, and the default for an invalid value.
- [ ] **Step 2:** `ng test --watch=false --browsers=ChromeHeadless --include='**/attack-rolls.spec.ts'` — FAIL.
- [ ] **Step 3: Implement.** Labels on confirm: `` `${label} ${confirmed ? 'bestätigt' : 'nicht bestätigt'}` ``; a critical is confirmed when the confirmation succeeds, a fumble when it fails.
- [ ] **Step 4:** Run the attack-rolls and enemy-schema specs — PASS.
- [ ] **Step 5: Commit** `Attack and parry roll logic (#84)`.

### Task 4: Store and show combat rolls

**Files:**
- Modify: `src/app/dice/enums/roll-type.enum.ts`, `src/app/dice/models/roll.ts`, `src/app/dice/services/dice-roller.service.ts` (+ spec), `src/app/dice/components/recent-rolls/recent-rolls.component.html` (+ spec)

**Interfaces:**
- Produces: `RollType.Attack = 'attack'`, `RollType.Parry = 'parry'`.
- Produces: `interface CheckRoll extends Roll { name: string; attribute: number; modifier: number; roll: number; confirmation: number | null; hitLocation: string | null; combatantId: string | null; }` and `interface WeaponDamageRoll extends Roll { name: string; expression: string; total: number; modifier: number; combatantId: string | null; targetCombatantId: string | null; damageStatus: 'pending' | 'applied' | 'rejected' | null; damageApplied: number | null; }`.
- Produces on `DiceRollerService`:
  - `rollCheck(kind: CheckKind, combatantId: string, name: string, value: number, modifier: number): Promise<{ id: string; roll: number }>` — d20, insert, return the row id.
  - `rollConfirmation(rollId: string): Promise<number>` — d20, `update({ confirmation })`.
  - `setHitLocation(rollId: string, location: string): Promise<void>`.
  - `rollWeaponDamage(combatantId: string, name: string, expression: string, modifier: number): Promise<{ id: string; total: number }>` — uses `parseDice`/`rollDice`; stores `dice_type = expression`, `dice_rolls = [total - modifier]`, `modifier`.
  - Inserts go through `api.from('rolls').insert(...).select('id').single()` (not `DataService.store`, which returns no id).
- `transformRolls` maps both new shapes; a `damage` row whose `dice_type` is not `/^d\d+$/` becomes a `WeaponDamageRoll`.

- [ ] **Step 1: Write failing tests:** `rollCheck` inserts `{ type: 'attack', combatant_id, name, attribute: 21, modifier: 2, roll, owner_id }` and resolves the id; `rollWeaponDamage('c', 'Dreizack', '1W6+7', 1)` with `Math.random` stubbed to 0 → total 9, stored `dice_type: '1W6+7'`; `transformRolls` maps an `attack` row with `hit_location` and a weapon damage row with `damage_status: 'pending'`; recent-rolls shows "Dreizack: AT 21 (+2) gewürfelt 12 – Erfolg" for an attack and "Dreizack: 9 TP (1W6+7)" for damage.
- [ ] **Step 2:** `ng test … --include='**/dice/**/*.spec.ts'` — FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4:** Same command — PASS.
- [ ] **Step 5: Commit** `Store attack, parry and weapon damage rolls (#84)`.

### Task 5: Roll popover on the combatant card

**Files:**
- Create: `src/app/combat/components/attack-roll/attack-roll.component.{ts,html,scss,spec.ts}`
- Modify: `src/app/combat/components/combatant/combatant.component.{ts,html,spec.ts}`, `src/app/combat/combat.module.ts`

**Interfaces:**
- Consumes: `attacksOf`, `checkResult`, `confirmResult` (Task 3); `DiceRollerService.rollCheck/rollConfirmation/setHitLocation/rollWeaponDamage` (Task 4); `EnemySchemaService.getCombatRollRules()`; `RulesService.getRulesConfig().hitLocations`.
- Produces: `AttackRollComponent` (`app-attack-roll`, `PopoverChild`, `props: { combatant: Combatant; combatants: Combatant[] }`); `CombatantComponent.canRoll: boolean` (GM, or `auth.user.id === combatant.person?.owner`) and `rollAttacks()`.
- `CombatantComponent` needs the session's combatants for the target list (Task 7): add `@Input() combatants: Combatant[]`, passed from the overview.

- [ ] **Step 1: Write failing tests:**
  - combatant spec: sword button shows for the GM on an enemy with attacks; for a player on their own PC with attacks; not for a player on someone else's PC; not when `stats` is `{}` or `attacks: []`.
  - attack-roll spec (random stubbed): AT button with Erschwernis 2 calls `rollCheck('attack', id, 'Dreizack', 21, 2)` and shows "Erfolg"; a roll of 20 shows "Patzer" and a *Bestätigen* button which calls `rollConfirmation` and shows "Patzer bestätigt"/"nicht bestätigt"; a hit with `hitLocations` rolls a zone and calls `setHitLocation` with the zone name; with empty `hitLocations`, no zone; TP button with TP ± 1 calls `rollWeaponDamage(id, 'Dreizack', '1W6+7', 1)` and shows the total.
- [ ] **Step 2:** `ng test … --include='**/combat/components/{combatant,attack-roll}/*.spec.ts'` — FAIL.
- [ ] **Step 3: Implement.** Combatant runs outside Konva, normal change detection; call `markForCheck()` after awaited rolls.
- [ ] **Step 4:** Same command — PASS; `npx tsc --noEmit -p tsconfig.app.json` clean.
- [ ] **Step 5: Commit** `Roll attacks from the combatant card (#84)`.

---

## PR 3: Damage requests

### Task 6: Migration 032 — `apply_damage()`

**Files:**
- Create: `supabase/migrations/032_apply_damage.sql`, `supabase/tests/032_apply_damage.test.sql`

**Interfaces:**
- Produces: `apply_damage(p_roll_id UUID, p_damage INTEGER) RETURNS VOID`, SECURITY INVOKER, `SET search_path = public, pg_temp`. Errors: not GM → `42501`; `p_damage < 0` → `22023`; roll not pending → `22023` ("Already handled"); target null or no `lep` row → `22023` ("Target cannot take damage").
- Steps inside: `SELECT … FOR UPDATE` the roll; if the target combatant has `person_id`, update `person_attributes` `lep` (030's trigger syncs the copy), else `combatant_attributes` `lep`; set `damage_status = 'applied'`, `damage_applied = p_damage`.
- `GRANT EXECUTE … TO authenticated`.

- [ ] **Step 1: Write the failing DB test:** player call → denied; GM applies 9 to a library enemy with lep 30 → 21 and status `applied`, `damage_applied = 9`; GM applies to a person combatant → `person_attributes` lep drops and the combatant copy follows; applying the same roll again → error; two pending requests on one target (25 then 10 from 30) → −5 (LE may go negative); target deleted → error; target without lep → error; `p_damage = -1` → error.
- [ ] **Step 2:** `bash supabase/tests/run.sh` — 032 FAILS.
- [ ] **Step 3: Write the migration.**
- [ ] **Step 4:** DB tests PASS; apply locally with `psql -f`.
- [ ] **Step 5: Commit** `apply_damage() for confirmed damage requests (#84)`.

### Task 7: Send a damage request

**Files:**
- Create: `src/app/combat/services/damage-request.service.ts` (+ spec)
- Modify: `src/app/combat/components/attack-roll/attack-roll.component.{ts,html,spec.ts}`

**Interfaces:**
- Produces on `DamageRequestService`:
  - `send(rollId: string, targetCombatantId: string): Promise<boolean>` — `update({ target_combatant_id, damage_status: 'pending' })`.
  - `watchRoll(rollId: string): Observable<WeaponDamageRoll | null>` — `realtime.watchOne('rolls', rollId)` mapped through the Task 4 transform (export it as `DiceRollerService.transformRoll(row)`).
  - `targetsFor(roller: Combatant, combatants: Combatant[]): Combatant[]` — active, not the roller, has an `lep` attribute.
- After a damage roll, the popover shows *Ziel wählen* with `targetsFor(...)`; after sending: "Wartet auf SL" → "Angewendet: {damageApplied} SP" / "Abgelehnt".

- [ ] **Step 1: Write failing tests:** `targetsFor` excludes the roller, inactive combatants and a free-text combatant without lep; `send` issues the update; the popover shows the three status texts as `watchRoll` emits `pending`, `applied` (9), `rejected`.
- [ ] **Step 2:** `ng test … --include='**/combat/**/{damage-request.service,attack-roll.component}.spec.ts'` — FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4:** Same command — PASS.
- [ ] **Step 5: Commit** `Send damage rolls as requests to the GM (#84)`.

### Task 8: GM confirmation prompt

**Files:**
- Create: `src/app/combat/components/damage-requests/damage-requests.component.{ts,html,scss,spec.ts}`
- Modify: `src/app/combat/services/damage-request.service.ts` (+ spec), `src/app/combat/components/overview/overview.component.html`, `src/app/combat/combat.module.ts`

**Interfaces:**
- Produces on `DamageRequestService`:
  - `watchPending(): Observable<WeaponDamageRoll[]>` — `realtime.watch('rolls', q => q.select('*').eq('damage_status', 'pending').order('created_at'), 'pending-damage', ['rolls'])`.
  - `apply(rollId: string, damage: number): Promise<string | null>` — `api.rpc('apply_damage', …)`; returns the error message or null.
  - `reject(rollId: string): Promise<boolean>` — `update({ damage_status: 'rejected' })`.
- Produces: `DamageRequestsComponent` (`app-damage-requests`, `@Input() combatants: Combatant[]`), rendered above the combatant list only for GMs. Each row: "{roller} → {target}: {total} TP ({expression}) RS {armorOf(target)} → [SP] [Bestätigen] [Ablehnen]", SP prefilled with `proposedDamage`. A request whose target is not in `combatants` or has no `lep` shows "Ziel nicht mehr im Kampf" and only *Ablehnen*. An `apply` error is shown on the row.

- [ ] **Step 1: Write failing tests:** two pending rolls render two rows oldest first; SP prefilled 9 for TP 12 vs `stats.rs` 3; editing SP to 15 then *Bestätigen* calls `apply(id, 15)`; *Ablehnen* calls `reject(id)`; a request with `targetCombatantId: null` shows only *Ablehnen*; component renders nothing for a player.
- [ ] **Step 2:** `ng test … --include='**/combat/**/damage-request*.spec.ts'` — FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4:** Same command — PASS.
- [ ] **Step 5: Commit** `GM confirms damage requests in the combat view (#84)`.

### Task 9: Docs and full verification

**Files:**
- Modify: `CLAUDE.md` (migration list: 031, 032; a short *Combat rolls (#84)* section: attacks in `combat_stats.attacks`, `combat_roll_rules`, damage requests on `rolls`, `apply_damage()`; test count)

- [ ] **Step 1:** Update `CLAUDE.md`.
- [ ] **Step 2:** Run `ng test --watch=false --browsers=ChromeHeadless` — all pass (note the new count); `npx tsc --noEmit -p tsconfig.app.json` — clean; `bash supabase/tests/run.sh` — all pass; `cd mcp && npm test` — pass.
- [ ] **Step 3:** In the running app (local Supabase): as a player, add a weapon to a PC, roll AT/PA/TP from the combat card, send damage to an enemy; as the GM, confirm it and watch LE drop.
- [ ] **Step 4: Commit** `Document combat rolls (#84)`.
