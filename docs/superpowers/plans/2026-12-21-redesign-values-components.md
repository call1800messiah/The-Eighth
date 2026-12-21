# Redesign 3c: Values Components Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The value building blocks for the Werte tab and the Held panel — value button, stepper, RuleRow, the values component, one shared roll modifier with toast results, and pinned rules in a new table — tested and shown on `/dev/ui`.

**Architecture:** Migration 039 adds `pinned_rules` (own-user RLS). Two root services in `shared/services/`: `CheckRollService` (modifier + last roll as signals, rolls through `DiceRollerService`, toast) and `PinnedRulesService`. Presentational standalone components in `shared/ui/`; `ui-values` takes a `Person` and uses both services.

**Tech Stack:** Angular 22 (signals, OnPush, standalone), PostgreSQL 16 (Supabase), Jasmine/Karma, SQL tests in `supabase/tests/`.

**Spec:** `docs/superpowers/specs/2026-12-21-redesign-values-components-design.md`

## Global Constraints

- Branch `redesign-3c-values`; PR into `redesign`.
- **No private data in commits, PR texts or files** (no session links, emails, user IDs); if it seems needed, ask the user one standalone question first.
- 3a/3b conventions: `src/app/shared/ui/<name>/`, standalone, OnPush, `input()`/`output()`, `Ui<Name>Component`, selector `ui-<name>`, exported by SharedModule, a spec each, colours only from tokens / `tint()`, rem, `te-*` classes, German copy, icons via `<app-icon>`, icon-only buttons with `aria-label`, no emoji, no CSS framework, one markup per component styled per breakpoint.
- **Modifier: +N always makes a check easier, in both editions** (user decision, against DSA 4 RAW).
- A string in a shell command never contains backticks or `$` meant for the target file: write such files with the editor.
- Before the PR: `npx tsc --noEmit -p tsconfig.app.json`, `ng test --watch=false --browsers=ChromeHeadless`, `ng build`, `ng build --configuration=production`, `MSYS_NO_PATHCONV=1 docker run --rm -v "D:/Repository/The-Eighth:/repo:ro" postgres:16 bash /repo/supabase/tests/run.sh`.

## Review Focus

- **Modifier sign per check type**: +3 makes an attribute check, a DSA 4 talent check and a DSA 5 talent check easier; `rolls.modifier` stores the old per-type convention — specs in Task 3.
- **Modifier after a failed store**: a roll whose insert fails still resets the modifier and shows the result (the dice were rolled) — spec in Task 3.
- **Pin by another user / on a hidden person**: refused — SQL test in Task 1.
- **Pin toggled while the write fails**: the row returns to its old state and a toast says so — spec in Task 5.
- **Filter with umlauts and case** ("korper" finds "Körperbeherrschung"): spec in Task 5.

---

### Task 1: Migration 039 `pinned_rules`

**Files:** Create `supabase/migrations/039_pinned_rules.sql`, `supabase/tests/039_pinned_rules.test.sql`; modify `CLAUDE.md` (migration list; "Migration 039 on an existing database": additive, apply alone with `psql -1 -v ON_ERROR_STOP=1`), `docker-compose.portainer.yml` (apply block like 038's).

**Interfaces:** table `pinned_rules(user_id UUID DEFAULT auth.uid(), person_id UUID, rule_id UUID, created_at TIMESTAMPTZ, PRIMARY KEY (user_id, person_id, rule_id))`, FKs `ON DELETE CASCADE` to `users`, `people`, `rules`.

- [ ] **Failing test** (style of `038_…test.sql`; gm/p1/p2/claude from fixtures; a GM-owned person `shown` shared with p1 via `document_access`, a hidden person `hidden`, one rule): p1 inserts a pin on `shown` → visible to p1; p2 sees 0 rows; p2's `DELETE` affects 0 rows (`test.affected`); p1 inserting `user_id = p2` → `test.denied`; p1 pinning `hidden` → `test.denied`; p1 deletes own pin → gone; `UPDATE` by p1 affects 0 rows; claude insert → denied; anon select → denied; deleting the person (as GM) and the rule removes their pins.
- [ ] Run the DB tests → FAIL (table missing).
- [ ] Implement as spec "Pins": RLS on, `REVOKE ALL … FROM anon`, select/delete `TO authenticated USING (user_id = (SELECT auth.uid()))`, insert `WITH CHECK (user_id = (SELECT auth.uid()) AND EXISTS (SELECT 1 FROM people WHERE people.id = person_id))`, no update policy, the three RESTRICTIVE assistant policies as in 037, `COMMENT ON TABLE`, `ALTER PUBLICATION supabase_realtime ADD TABLE pinned_rules`.
- [ ] Run → PASS (all suites). Docs. Commit "Add pinned_rules for pins per user and character".

### Task 2: Data the components need

**Files:** Modify `src/app/rules/models/allowed-attribute.ts`, `src/assets/the-eighth/rules.json`, `src/assets/tde5/rules.json`, `src/app/people/models/{skill,spell,liturgy,feat,cantrip}.ts`, `src/app/people/services/people.service.ts` (+ spec), `src/app/dice/services/dice-roller.service.ts` (+ spec).

**Interfaces (produces):**
- `AllowedAttribute.group?: 'main'` — set on the eight base attributes (MU KL IN CH FF GE KO KK) in both rules files.
- Optional `category?: string` on `Skill`, `Spell`, `Liturgy`, `Feat`, `Cantrip`; `encumbrance?: string` on `Skill`, filled from the rule in `PeopleService` transform.
- `DiceRollerService.attributeCheck(attribute: number, modifier: number, name?: string): { dice: number[]; result: number }` and `skillCheck(first, second, third, skill, modifier, name?): { dice: [number, number, number]; result: number }`; `rollAttributeCheck` / `rollSkillCheck` return `.result` of these (unchanged signatures and modifier convention).

- [ ] **Failing tests:** people spec — a person row with a skill whose rule has `category: 'Körperliche Talente'`, `encumbrance: 'BE-2'` resolves to a skill with both; a feat/spell/liturgy/cantrip carries its rule's category. Dice spec — `skillCheck` with `Math.random` stubbed returns the three dice and the same `result` `rollSkillCheck` returns; `attributeCheck` returns one die and `attribute - (die + modifier)`.
- [ ] Run `npx ng test --watch=false --browsers=ChromeHeadless --include='src/app/{people/services,dice/services}/*.spec.ts'` → FAIL.
- [ ] Implement; add the `group` flags. Run → PASS. Commit "Carry rule categories and check dice for the values components".

### Task 3: `CheckRollService` and `PinnedRulesService`

**Files:** Create `src/app/shared/services/check-roll.service.ts` (+ spec), `src/app/shared/services/pinned-rules.service.ts` (+ spec).

**Interfaces (produces):**
- `export interface CheckResult { name: string; modifier: number; dice: number[]; success: boolean; text: string }`
- `CheckRollService` (root): `readonly modifier: Signal<number>`, `setModifier(value: number): void`, `step(delta: 1 | -1): void`, `readonly lastRoll: Signal<CheckResult | null>`, `rollAttribute(name: string, value: number): CheckResult`, `rollSkill(name: string, attributes: [number, number, number], skill: number): CheckResult`. Edition from `RulesService.getRulesConfig()` (read once). Resets modifier and last roll when `AuthService.user$` changes user id.
- `PinnedRulesService` (root): `watch(personId: string): Observable<ReadonlySet<string>>` (`RealtimeService.watch('pinned_rules', q => q.select('rule_id').eq('person_id', personId), 'pinned-rules-' + personId)`), `toggle(personId: string, ruleId: string, pinned: boolean): Promise<boolean>` (insert `{ person_id, rule_id }` / delete by both; false on error).

Sign conversion (spec): the user's modifier `m` goes to `attributeCheck(value, -m, …)`, edition 4 `skillCheck(…, -m, …)`, edition 5 `skillCheck(…, +m, …)`. Success: attribute check `result >= 0`; edition 4 talent `result > 0` (`validateSkillCheck` returns ≥ 1 on success, negative on failure); edition 5 talent `result >= 0`. The TaP* in the toast is `result`. Pin all three in tests.

Toast text (exact): name, then ` +3`/` −2` when `m ≠ 0`, then ` · ` dice joined by ` · `, then ` · Gelungen` plus `, <n> TaP* übrig` for talents, or ` · Misslungen`. Example: `Mechanik +3 · 4 · 12 · 9 · Gelungen, 14 TaP* übrig`.

- [ ] **Failing tests** (dice service and toast mocked): modifier `step(1)` twice → 2; a roll resets it to 0 and sets `lastRoll`; `rollAttribute('MU', 12)` with modifier +3 calls `attributeCheck(12, -3, 'MU')`; edition 4 `rollSkill` with +3 passes `-3`; edition 5 passes `+3`; toast text for a success and a failure exactly as above (no modifier part when 0); a user change resets modifier and last roll; when the dice service's store fails (it logs, does not throw) the result is still returned and the modifier reset. Pins: `watch` maps rows to a Set with the per-person cache key; `toggle(…, true)` inserts, `false` deletes, error → false.
- [ ] Run `--include='src/app/shared/services/{check-roll,pinned-rules}.service.spec.ts'` → FAIL.
- [ ] Implement. Run → PASS. Commit "Add CheckRollService and PinnedRulesService".

### Task 4: Value button, stepper, rule row, modifier, last roll

**Files:** Create `src/app/shared/ui/{value-button,stepper,rule-row,roll-modifier,last-roll}/` (component, html, scss, spec each); modify `src/app/shared/shared.module.ts` (import + export), `src/app/shared/icon/icons.ts` (Lucide `pin` and `info` if missing).

**Interfaces (produces):**
- `ui-value-button`: inputs `value: number | string`, `label: string`, `caption?: string`, `layout: 'inline' | 'tile'` (default inline); output `roll: void`. Button `te-value`, aria-label `<label> würfeln, Wert <value>`.
- `ui-stepper`: inputs `value: number`, `label: string`, `min?`, `max?`, `signed = false` (shows `+3`, `0`, `−2`); output `valueChange: number`. Buttons `te-step`, aria-labels `<label> verringern` / `<label> erhöhen`, disabled at `min`/`max`.
- `export interface RuleRowView { id: string; name: string; kind: 'check' | 'technique' | 'plain'; check?: string; value?: number | string; level?: string; details?: string }`
- `ui-rule-row`: inputs `rule: RuleRowView`, `pinned = false`, `canPin = true`; outputs `roll`, `pin: boolean` (the new state), `info`. `check` kind: pin `te-toggle` (`aria-pressed`, `<name> anheften`), name, `check` text ("MU/KL/FF"), `ui-value-button`, (i) `Regel zu <name>`. `technique`: name, `check` ("BE-2"), value as plain `te-value`-looking text (not a button), (i). `plain`: name, level bold (`te-rule__level`), details `· …` muted (`te-rule__detail`), (i). Markup classes as `docs/design/components/RuleRow/preview.html`.
- `ui-roll-modifier`: `ui-stepper` bound to `CheckRollService.modifier` (`signed`, label "Modifikator"), text "gilt für den nächsten Wurf".
- `ui-last-roll`: "Letzter Wurf", `lastRoll().name` + modifier, dice right, outcome line (success in the success token colour); nothing when `lastRoll()` is null.

- [ ] **Failing specs:** value button emits `roll` on click, aria-label as above, tile shows caption; stepper emits `value ± 1`, disables at bounds, signed formatting (`+3`, `−2` with U+2212); rule row: three variants render as specified, pin emits the toggled state and sets `aria-pressed`, `canPin=false` hides the pin, a value of 0 renders as `0`, (i) emits `info`; roll modifier steps the service; last roll renders the service's result and nothing when null.
- [ ] Run `--include='src/app/shared/ui/{value-button,stepper,rule-row,roll-modifier,last-roll}/*.spec.ts'` → FAIL.
- [ ] Implement (styles from `components/bundle.css` reference, tokens only). Run → PASS. Commit "Add value button, stepper, rule row, roll modifier and last roll".

### Task 5: `ui-values`

**Files:** Create `src/app/shared/ui/values/` (component, html, scss, spec), `src/app/shared/ui/values/rule-rows.ts` (+ spec: pure view-model builders); modify `shared.module.ts`.

**Interfaces:**
- Consumes Tasks 2–4. `rule-rows.ts`: `toRuleRow(rule: Skill | Spell | Liturgy, attributes: Attribute[]): RuleRowView` (check when all three attribute codes are set → `check` "MU/KL/FF" upper-case; else `encumbrance` → technique; else plain with `value` as level); `toPlainRow(rule: Advantage | Disadvantage | Feat | Cantrip): RuleRowView`; `groupByCategory<T extends { category?: string }>(items: T[]): { category: string; items: T[] }[]` (missing category → "Ohne Kategorie", last; groups sorted 'de'); `matchesFilter(name: string, filter: string): boolean` (case- and diacritic-insensitive via `normalize('NFD')`).
- `ui-values`: input `person: Person`; output `ruleInfo: string` (rule id). Attribute definitions from `RulesService.getRulesConfig()`.

- [ ] **Failing specs:** rule-rows — Mechanik with KL/KL/FF → check row "KL/KL/FF"; a combat technique with `encumbrance: 'BE-2'` and no attributes → technique "BE-2"; a liturgy without attributes → plain with its value as level; `matchesFilter('Körperbeherrschung', 'korper')` true; groups sorted with "Ohne Kategorie" last. Component (services mocked) — main attributes (`group: 'main'`) as tiles, others with `rollType` as small value buttons, others plain, bars left out; tapping MU calls `rollAttribute('Mut', 12)`; tapping a check row calls `rollSkill(name, [kl, kl, ff], value)` with the person's current attribute values; pinned rules appear in "Angeheftet" and in their own group, the section count counts each once; pinning calls `toggle` and on `false` restores the row and shows the toast "Anheften hat nicht geklappt."; the filter "korper" leaves only matching rows across Talente, Zauber, Liturgien and Angeheftet; empty sections are absent; (i) emits `ruleInfo`.
- [ ] Run `--include='src/app/shared/ui/values/*.spec.ts'` → FAIL.
- [ ] Implement (sections per spec "ui-values"; columns by CSS container width, one markup). Run → PASS. Commit "Add ui-values".

### Task 6: `/dev/ui`, docs, checks

**Files:** Modify `src/app/dev/ui-preview/ui-preview.{component.ts,component.html,samples.ts,component.spec.ts,component.scss}`, `CLAUDE.md` (Redesign components line: the 3c components and both services; the test count), `.claude/skills/UX-DESIGN-GUIDE.md` (building-block list: the values component is there).

- [ ] Samples: a person like Katun (attributes, a few talents incl. a combat technique, advantages, feats, a spell) in `ui-values`; `ui-roll-modifier` and `ui-last-roll` beside it; stand-in `PinnedRulesService` (in-memory) and the real `CheckRollService` with a stand-in dice service. Preview spec: the new sections render.
- [ ] All checks from Global Constraints; browser check of `/dev/ui` at 1440 / 390 px (tap a value → toast and last roll; pin → Angeheftet).
- [ ] Commit "Show the values components on /dev/ui; document them". Check commits for private data.
