# Redesign step 3c: values components

Issue #110 (part 3 of 3), milestone "UI redesign" (#106–#124). Step 3 builds the shared building blocks before the pages (steps 4–9), in three PRs: 3a display components, 3b editing components, **3c values** (this document). Branch `redesign-3c-values`, PR into `redesign`.

## Intent

The person page's **Werte** tab and the **Held** panel show the same values: the attributes as tiles, advantages, disadvantages, feats, and talents, spells and liturgies as rows, with talents pinned to the top. Tapping a value rolls it with the current roll modifier. Both places use the same components, so they look and behave alike and the page steps only place them.

Today a roll asks for its modifier with `window.prompt` (`CapabilityListComponent.rollCapability`, `AttributesComponent.rollAttribute`) and the result only lands in the roll history. The design replaces that with one modifier stepper in the Held panel that applies to the next roll and then resets, and a "Letzter Wurf" box.

## Goals

- Value button, stepper and RuleRow as presentational components, matching `docs/design/components/{Button,RuleRow}` and the boards "Person · Werte (Katun)" and "Charakterbogen · offen neben einer Seite".
- `ui-values`: attribute tiles plus rule groups by category, with the **Angeheftet** group first among talents and a filter field.
- One roll modifier and one last roll for the whole app, shared by the Werte tab and the Held panel.
- Roll results as a toast (`ToastService.show`), in addition to the roll history as today.
- Pins per user and character in a new table, private to the user.
- Samples on `/dev/ui`.

## Non-goals

- Wiring into the person page or the Held panel (steps 4 and the panel step). The old `CapabilityListComponent`, `AttributesComponent` and `StatsComponent` stay as they are until their pages are converted.
- Editing values (the pencil per section on the Werte tab). That comes with the person page; the components here take a `canEdit`-free, read-and-roll view.
- Attacks with AT / PA / TP buttons and the TP ± stepper in the panel: the attack rows belong to the Kampf tab and panel step. The value button and stepper built here are what they will use.
- A fixed category list for rules (the design wants one; today `rules.metadata.category` is free text). Grouping uses the text as it is; a fixed list belongs to the rules page.
- Criticals and fumbles for talent checks (two 1s / two 20s). The existing `validateSkillCheck` / `validateSkill5Check` decide the outcome, unchanged.

## Anti-goals

- A modifier that silently survives a roll, or that leaks into combat rolls (attack rolls keep their own Erschwernis).
- A pin visible to, or writable by, another user, or by the assistant.
- A second copy of the roll logic per page.

## Approaches

- **A. Two shared services plus a self-loading values component (picked).** A roll service holds the modifier and the last roll as signals and rolls through the existing `DiceRollerService`; a pins service watches and toggles the user's pins. `ui-values` takes a person and uses both, like `ui-access` and `ui-image-widget` load their own data. One place for the roll rules; the Werte tab and the panel each place `<ui-values>`.
- **B. Everything presentational; pages wire rolling and pins.** Simpler components, but the modifier, the toast and the pin handling would be written twice and could drift.
- **C. Modifier and toast in `DiceRollerService`.** No new service, but that service also serves combat rolls and the dice tool; one modifier there would leak into attack rolls. Ruled out.

The user picked A. Roll results go to a toast when they were asked (the user: "Do a toast, we already have the mechanics").

## Design

### Pins: migration 039 `pinned_rules`

```sql
CREATE TABLE pinned_rules (
  user_id   UUID NOT NULL DEFAULT auth.uid() REFERENCES users(id) ON DELETE CASCADE,
  person_id UUID NOT NULL REFERENCES people(id) ON DELETE CASCADE,
  rule_id   UUID NOT NULL REFERENCES rules(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, person_id, rule_id)
);
```

- RLS as in 037 (`spotify_connections`): select, insert and delete only for `user_id = auth.uid()`, `TO authenticated`; no update (a pin is added or removed); `REVOKE ALL … FROM anon`; RESTRICTIVE policies refusing the assistant's writes. No assistant read policy: pins are personal UI state, not campaign data.
- Inserting needs the person to be visible to the user: the insert check adds `EXISTS (SELECT 1 FROM people WHERE id = person_id)` (RLS-filtered), so nobody pins a hidden person and learns it exists.
- `COMMENT ON TABLE`. Member of `supabase_realtime`, so a pin made in the panel shows on the Werte tab in another tab or device.
- Additive; on an existing database apply it alone with `psql -1 -v ON_ERROR_STOP=1`. CLAUDE.md migration list and a deploy note, `docker-compose.portainer.yml` apply block.
- Test `supabase/tests/039_pinned_rules.test.sql`: a player pins and unpins on a person they see; cannot see or delete another user's pin; cannot insert a pin for another user or on a hidden person; the assistant and anon are refused; deleting the person or the rule removes the pins.

### `PinnedRulesService` (`shared/services/pinned-rules.service.ts`)

- `watch(personId): Observable<ReadonlySet<string>>`: the rule ids the current user pinned on the person, through `RealtimeService.watch('pinned_rules', …)` with a cache key per person.
- `toggle(personId, ruleId, pinned: boolean): Promise<boolean>`: insert or delete; false on error.

### `CheckRollService` (`shared/services/check-roll.service.ts`)

State as signals, in memory, reset on sign-out or a change of user (as the panel does):

- `modifier: Signal<number>`, `setModifier(n)`, `step(±1)`.
- `lastRoll: Signal<CheckResult | null>`, where `CheckResult = { name, modifier, dice: number[], success: boolean, text }`.

**The modifier's meaning (the user's decision): +N always makes a check easier, in both editions.** This is deliberately against DSA 4 RAW, where +N is an Erschwernis. The old check code is not consistent about the sign (`rollAttributeCheck` and `validateSkillCheck` treat positive as harder, `validateSkill5Check` as easier), so `CheckRollService` converts at the edge: it passes `-modifier` to the attribute check and the edition 4 talent check, and `+modifier` to the edition 5 talent check. `rolls.modifier` therefore keeps the old per-type convention, and the roll history reads old and new rolls alike. The stepper says "+3" and the toast "Mechanik +3"; combat attack rolls keep their own Erschwernis, unchanged.

Rolling:

- `rollAttribute(name, value)`: one d20 against the attribute through `DiceRollerService`, success when roll ≤ value + modifier.
- `rollSkill(name, values: [n, n, n], skill)`: three d20 through `DiceRollerService`, outcome from the existing validation (edition 4 or 5 as today), with the modifier converted as above.
- Each roll stores to `rolls` as today, uses and then resets the modifier to 0, sets `lastRoll`, and shows a toast: "Mechanik +3 · 4 · 12 · 9 · Gelungen, 14 TaP* übrig" / "… · Misslungen" (the modifier part only when not 0; wording settled in the plan from the design's "Letzter Wurf" box).
- `DiceRollerService` gets the dice back: today `rollSkillCheck` and `rollAttributeCheck` return only the net value. Add `skillCheck(…)` / `attributeCheck(…)` that return `{ dice, result }`; the old methods delegate to them, so their callers and specs are unchanged.

### Presentational components (`shared/ui/`, standalone, OnPush, signal inputs)

- **`ui-value-button`**: a `te-value` button. Inputs `value` (number or text, e.g. "1W6+4"), `label` (for the aria-label "<label> würfeln, Wert <value>"), optional `caption` (the tile's "MU" above the number) and `layout: 'inline' | 'tile'`. Output `roll`.
- **`ui-stepper`**: `te-step` − / value / +. Inputs `value`, `label`, optional `min`/`max`, `signed` (shows "+3"). Output `valueChange`. Buttons "<label> verringern" / "erhöhen".
- **`ui-rule-row`**: one row per rule, two variants as in the README:
  - with a check: pin toggle (`te-toggle`, `aria-pressed`, "<name> anheften"), name, the check attributes as "MU/KL/FF", the value as `ui-value-button`, (i);
  - without a check (advantage, disadvantage, feat): name, level bold, details muted after a dot, (i).
  - Which variant (my call, from the builder check): a rule is a **check row** only when it has all three check attributes; then it has a pin and a roll button. A talent without them but with an `encumbrance` (combat techniques) shows its BE ("BE-2") in the check column and its value as a plain value, no pin, no roll. Every other rule, including the-eighth's liturgies (no check attributes in that tenant) and tde5 cantrips, is a **plain row**: name, value or level bold, details muted.
  - Outputs `roll`, `pin`, `info`. Inputs `rule` (a small view model), `pinned`, `canPin`.
- **`ui-roll-modifier`** and **`ui-last-roll`**: thin components bound to `CheckRollService` (the panel's "Modifikator … gilt für den nächsten Wurf" and the "Letzter Wurf" box), so the panel step only places them.

### `ui-values`

- Input `person: Person`; optional `columns` hint is left to CSS (the Werte tab spreads groups over columns, the panel stacks them; one component, styled per container width, no second markup).
- Sections: **Eigenschaften** (main attributes as tiles, the rest small, "MR 6", hint "Wert antippen zum Würfeln"), **Vorteile** and **Nachteile**, **Sonderfertigkeiten** (columns by category), **Talente · n** with a filter field (by name, case- and accent-insensitive), then **Zauber**, **Liturgien** and **Zaubertricks** (tde5 cantrips; `category` added to them too), each grouped by category with counts.
- **Angeheftet** (my call): one group at the top of the Talente section holding every pinned check row, whether talent, spell or liturgy. A pinned row also stays in its own group, as the RuleRow README says ("also appear"); section counts count each rule once. The filter applies to every rule row, Angeheftet included.
- **Which attributes roll** (my call): exactly those with a `rollType` in `allowedAttributes` are value buttons; the others (GS, INI, WS, RS, BE, SO in the-eighth) are plain values. AT-, PA- and FK-Basiswert have `rollType: 'attribute'` and roll here as attribute checks with the shared modifier; the anti-goal concerns the combat view's attack rolls, which keep their own modifier.
- Which attributes are main ones: a new optional `group: 'main'` on the attribute definitions in `assets/{tenant}/rules.json` (`AllowedAttribute`), set on MU … KK in both tenants; the design names this flag. Attributes with `displayStyle: 'bar'` (energies) are left out; they belong to the energy strip.
- Needs `category` on the person's skills, spells, liturgies and feats and `encumbrance` on skills: `PeopleService.transform` adds them from the rule (additive optional fields).
- Rolling calls `CheckRollService`; pinning calls `PinnedRulesService.toggle` (optimistic, reverted with a toast on failure); (i) emits `ruleInfo(ruleId)`, which the page turns into the rule card (the rule card lives in RulesModule).
- Empty sections are left out. Values of 0 look like any other value.

### `/dev/ui` and docs

Samples for every component with stand-in services, as in 3b. CLAUDE.md "Redesign components" line, the migration list and deploy note; the UX guide's building-block list.

## Constraints

- CLAUDE.md redesign rules: tokens only, `te-*` classes, rem, no CSS framework, one markup per component styled per breakpoint, `<app-icon>` (Lucide; `pin` icon to be added), German UI text, no emoji.
- The checks before every redesign PR: `tsc --noEmit`, the full headless suite, `ng build`, plus the DB tests.
- Keep `tde5` working: edition 5 rolls through `validateSkill5Check`, its attributes get the same `group` flag.

## Left to the builder (marked as the builder's calls)

- Exact toast wording, within the design's "Letzter Wurf" vocabulary.
- The view model the rows take (built from `Person` inside `ui-values`).
- Focus and keyboard: every value, pin and (i) is a real button; the filter is a labelled `te-input`.

## Single-campaign assumption

Pins are per user, person and rule; nothing in them is per campaign. For multi-campaign support the person already scopes them, so no change is expected.
