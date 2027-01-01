# Übersicht Sessions Block Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A "Sessions" block on the Übersicht that reminds everyone of the last session (and shows GMs the next one) with the titles of its visible items, grouped by type.

**Architecture:** A pure function `overviewSessions()` in `src/app/overview/sessions.ts` picks the sessions and their visible items from data that is already watched (`FlowService.getFlows()`, `MentionService.getTargets()`). A small OnPush component `app-overview-sessions`, declared in `OverviewModule`, renders it; `OverviewComponent` places it under the characters.

**Tech Stack:** Angular 22 (signals, OnPush, `standalone: false` as in the overview module), Jasmine/Karma, SCSS on tokens.

**Spec:** `docs/superpowers/specs/2027-01-01-overview-sessions-design.md`

## Global Constraints

- Branch `redesign-122-123-overview`; no migration.
- No query filters for access: which sessions a player gets is RLS. Which *items* are shown is decided only by `MentionService.getTargets()`; person names through `visibleName()` (`src/app/people/person-access.ts`).
- Group order: Abenteuer, Orte, Personen, Notizen, i.e. types `quest`, `place`, `person`, `note`; labels `LOOKUP_LABELS[type].many` (`src/app/core/models/lookup.ts`).
- Labels "Letzte" / "Nächste"; block heading "Sessions" (`h2.te-label`, as the other sections).
- Dates with `toLocaleDateString('de-DE')`, as the sessions list.
- Styling: tokens and `te-*` classes only, no CSS framework, one markup for all breakpoints, rem units.
- Before the PR: `npx tsc --noEmit -p tsconfig.app.json`, `ng test --watch=false --browsers=ChromeHeadless`, `ng build`.

## Review Focus

1. A session without a title: the line shows label and date only, no stray " · ".
2. A session dated today: it is "next" (GM), never "last", whatever the time of day.
3. Targets not yet loaded (`null`): the session line shows, with no groups, and no item appears before it is known to be visible.
4. A player whose only shared session lies in the future: no block at all.
5. A person the player may not see fully: only the first name, as in the search.

Each has a test in Task 1.

---

### Task 1: `overviewSessions()`

**Files:**
- Create: `src/app/overview/sessions.ts`
- Test: `src/app/overview/sessions.spec.ts`

**Interfaces:**
- Consumes: `Flow`, `FlowItem` (`src/app/flow/models`), `entityIdOf()` and `nextFlow()` (`src/app/flow/flow-choice.ts`), `MentionTarget` (`src/app/core/services/mention.service.ts`), `LookupRef`, `LOOKUP_LABELS`, `lookupKey()` (`src/app/core/models/lookup.ts`), `visibleName()`, `AuthUser` (`src/app/auth/models/auth-user`).
- Produces:
  ```ts
  export type SessionItemType = 'quest' | 'place' | 'person' | 'note';
  export interface SessionGroup { type: SessionItemType; label: string; items: LookupRef[] }
  export interface OverviewSession { kind: 'last' | 'next'; flow: Flow; groups: SessionGroup[] }
  export function overviewSessions(flows: Flow[], targets: MentionTarget[] | null, viewer: AuthUser | null, now: Date): OverviewSession[];
  ```

- [ ] **Step 1: Write the failing spec**

Fixtures: `now = new Date(2027, 0, 1, 20, 0)`; flows (as `any`) `old` (2026-11-30), `last` (2026-12-14, title "Der Sturm"), `today` (2027-01-01, title "Im Nebel"), `later` (2027-01-15); dates built with `new Date(y, m, d)`. `last.items` in this order: note n1, person p1, quest q1, place h1, place h2, quest q-hidden. Targets: q1 "Logbuch", h1 "Havena", h2 "Hafen", p1 "Rondrian Sturmfels" (owner "other"), n1 "Fischer". Users: `gm = { id: 'gm', isGM: true }`, `player = { id: 'p', isGM: false, viewName: false }`.

Tests (names and assertions):
- `'gives a player the newest session before today'`: `overviewSessions(flows, targets, player, now).map(s => [s.kind, s.flow.id])` equals `[['last', 'last']]`.
- `'gives a GM the last and the next session, today counting as next'`: for `gm` equals `[['last', 'last'], ['next', 'today']]`.
- `'groups the visible items by type in a fixed order, each in session order'`: groups of the player's last session map to `[type, names]` and equal `[['quest', ['Logbuch']], ['place', ['Havena', 'Hafen']], ['person', ['Rondrian']], ['note', ['Fischer']]]`; `groups[0].label` is `'Abenteuer'`; each item is a `LookupRef` (`{ type, id, name }`), e.g. `groups[1].items[0]` equals `{ type: 'place', id: 'h1', name: 'Havena' }`.
- `'shows a GM the full name of a person'`: the GM's person item name is `'Rondrian Sturmfels'`.
- `'drops empty groups and shows no items before the targets are known'`: with `targets = null` the player still gets the `last` session with `groups` `[]`; with targets containing only q1 the groups are just `[['quest', ['Logbuch']]]`.
- `'shows nothing when no session lies before today'`: a player with flows `[today, later]` gets `[]`; a GM gets only `[['next', 'today']]`.
- `'gives nothing before the viewer is known'`: `viewer = null` gives `[]`.

- [ ] **Step 2: Run it to verify it fails**

Run: `ng test --watch=false --browsers=ChromeHeadless --include='src/app/overview/sessions.spec.ts'`
Expected: FAIL, `sessions` module not found.

- [ ] **Step 3: Implement `overviewSessions()`**

Last = the flow with the greatest `date` among those before the start of `now`'s local day (same day start as `nextFlow()`); next = `nextFlow(flows, now)`, only when `viewer.isGM`. Return `[]` for `viewer === null`. Items: keep those whose `lookupKey({ type, id: entityIdOf(item) })` is among the targets' keys; the name is the target's `name`, through `visibleName(viewer, { name, owner })` for `person`. `targets === null` gives no groups.

- [ ] **Step 4: Run it to verify it passes**

Run: same as Step 2. Expected: all 7 PASS.

- [ ] **Step 5: Commit**

```bash
git add src/app/overview/sessions.ts src/app/overview/sessions.spec.ts
git commit -m "Pick the last and next session for the Übersicht (#122)"
```

### Task 2: `app-overview-sessions` on the Übersicht

**Files:**
- Create: `src/app/overview/components/overview-sessions/overview-sessions.component.{ts,html,scss,spec.ts}`
- Modify: `src/app/overview/overview.module.ts` (declare it), `src/app/overview/components/overview/overview.component.{ts,html}`, `CLAUDE.md` (section *Übersicht, pins and settings*)

**Interfaces:**
- Consumes: `overviewSessions()`, `OverviewSession` from Task 1; `EntityLinkDirective` (`a[entityLink]`, input `entityLink: LookupRef`, exported by SharedModule).
- Produces: `OverviewSessionsComponent`, selector `app-overview-sessions`, `standalone: false`, OnPush, one required signal input `sessions: OverviewSession[]`.

- [ ] **Step 1: Write the failing component spec**

Configure with `declarations: [OverviewSessionsComponent]`, `imports: [RouterModule.forRoot([])]`, `schemas: [NO_ERRORS_SCHEMA]` (the entity link directive is left out; its own spec covers the click and `href`). Input: one `last` session (flow id `f1`, date 2026-12-14, title "Der Sturm") with a `quest` group holding `{ type: 'quest', id: 'q1', name: 'Logbuch' }`, and one `next` session (flow id `f2`, date 2027-01-15) without a title and no groups.

Tests:
- `'shows label, date and title, linked to the session'`: first `.session a.head` text contains `'Letzte'`, `'14.12.2026'` and `'Der Sturm'`; its `href` ends with `/flow/f1`.
- `'leaves out the separator when a session has no title'`: the second `.head` text, trimmed and with whitespace collapsed, equals `'Nächste · 15.1.2027'` (`de-DE` does not pad), with no trailing `·`.
- `'lists the items of a group under its label'`: `.group dt` text `'Abenteuer'`, `.group dd a` text `'Logbuch'`.

- [ ] **Step 2: Run it to verify it fails**

Run: `ng test --watch=false --browsers=ChromeHeadless --include='src/app/overview/components/overview-sessions/*.spec.ts'`
Expected: FAIL, component not found.

- [ ] **Step 3: Implement the component**

Markup: a `.session` per entry with an `a.head` (`routerLink` `['/flow', flow.id]`) holding the label, date and (if any) title joined by " · ", then a `dl` with one `.group` per group (`dt` label, `dd` with `<a [entityLink]="item">` per item, which sets its own `href`, separated by " · "). Compact: tokens for spacing, `te-small` for the date, labels in `te-label` style. Declare it in `OverviewModule`.

- [ ] **Step 4: Run it to verify it passes**

Run: same as Step 2. Expected: 3 PASS.

- [ ] **Step 5: Wire it into the Übersicht**

In `OverviewComponent`: `flows = toSignal(inject(FlowService).getFlows(), { initialValue: [] })`, `targets = toSignal(inject(MentionService).getTargets(), { initialValue: null })`, `sessions = computed(() => overviewSessions(this.flows(), this.targets(), this.user(), new Date()))`. In the template, directly after the characters section: `@if (sessions().length) { <section class="sessions"><h2 class="te-label">Sessions</h2><app-overview-sessions [sessions]="sessions()" /></section> }`. If `overview.component.spec.ts` now fails on a missing provider, add `FlowService` / `MentionService` mocks returning `of([])` / `of(null)`.

- [ ] **Step 6: CLAUDE.md**

Add under *Übersicht, pins and settings*: "`overviewSessions()` (`overview/sessions.ts`) picks the Sessions block: the newest session before today for everyone, the next one (`nextFlow()`) for GMs; items only if they are in `MentionService.getTargets()`, person names through `visibleName`."

- [ ] **Step 7: Full verification**

Run: `npx tsc --noEmit -p tsconfig.app.json`, then `ng test --watch=false --browsers=ChromeHeadless`, then `ng build`.
Expected: tsc exit 0, `TOTAL: <n> SUCCESS` with 0 failed, build without errors.

- [ ] **Step 8: Commit**

```bash
git add src/app/overview CLAUDE.md
git commit -m "Show the last and next session on the Übersicht (#122)"
```
