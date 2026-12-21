# Redesign 2: App Shell Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace header, sidebar and footer with one responsive `AppShellComponent` (nav rail, main pane, right panel, tool strip; top bar, tabs and sheets on smaller screens), route every popover into the panel, add the Live chip, and restyle login and toasts.

**Architecture:** `PanelService` (signals) owns what the right panel shows; `PopoverService` keeps its API and delegates to it, so the 37 popover callers stay unchanged. One shell template; CSS at the step-1 breakpoint mixins decides rail vs. top bar, docked panel vs. sheet. New components are standalone and imported into `CoreModule`.

**Tech Stack:** Angular 22 (signals, standalone components inside NgModules), SCSS on the step-1 tokens, Supabase realtime via `RealtimeService`, Lucide icons (inline SVG).

**Spec:** `docs/superpowers/specs/2026-12-20-redesign-app-shell-design.md`

## Global Constraints

- Branch `redesign-2-shell`; the PR goes into `redesign` (check the base!), never `development`.
- One shell, styled per breakpoint; no duplicated templates per device.
- New styles only on tokens, `tint()`, `te-*` classes, `glass-pane`, breakpoint mixins (`phone`, `tablet`, `tablet-up`, `desktop`). No colour literals, no CSS framework.
- The 37 `showPopover()` callers and their edit components are not changed.
- No migrations.
- UI copy German, short; no emoji; every icon-only button has an `aria-label`.
- Before the PR: `npx tsc --noEmit -p tsconfig.app.json`, `ng test --watch=false --browsers=ChromeHeadless`, `ng build`.

## Review Focus

- **A popover opened while another is open** (e.g. a delete confirmation from inside an edit form): must keep today's behaviour (logged error, ignored) — test in Task 2.
- **GM status changing while a form is open** (logout, role loaded late): the open popover must close, as `PopoverComponent` does today — test in Task 2.
- **Navigating with a popover form open**: the form stays (panel stays open) and still saves — test in Task 5.
- **Logged-out visitor and `/auth/logout`**: no rail, tools or tabs; nothing that queries GM-only tables — test in Task 5.
- **`tde5`** (no ornament set): panes show only glass edges, nothing broken — checked in Task 6's browser pass.

---

### Task 1: Icon component

**Files:**
- Create: `src/app/shared/icon/icon.component.ts`, `icon.component.spec.ts`, `src/app/shared/icon/icons.ts`
- Modify: `src/app/shared/shared.module.ts` (import + export `IconComponent`), the third-party licence notice if the repo has one (`grep -ril "license" src/ angular.json`; else a comment in `icons.ts`)

**Interfaces:**
- Produces: `<app-icon name="users" />` (standalone, selector `app-icon`, `name = input.required<IconName>()`), renders `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">` with the icon's inner markup; size from CSS (`1em` default). `IconName` is the union of the keys of `ICONS` in `icons.ts`.
- Icons (Lucide names, copied from `lucide-static` 1.x, ISC): `layout-dashboard` (Übersicht), `scroll-text` (Sessions), `swords` (Kampf), `users` (Personen), `map-pin` (Orte), `compass` (Abenteuer), `images` (Galerie), `hammer` (Projekte), `notebook-pen` (Notizen), `backpack` (Inventar), `book-open` (Regeln), `trophy` (Achievements), `skull` (Gegner), `file-pen` (Entwürfe), `settings`, `log-out`, `id-card` (Held), `dices` (Würfeln), `history` (Würfe), `volume-2` (Sounds), `menu`, `ellipsis` (Mehr), `x`, `arrow-left`.

- [ ] **Step 1: Failing spec:** renders an `svg` with `stroke="currentColor"`, `aria-hidden="true"` and non-empty content for `name="users"`; every key of `ICONS` renders non-empty.
- [ ] **Step 2:** `ng test --watch=false --browsers=ChromeHeadless --include='src/app/shared/icon/**'` — FAIL (module missing).
- [ ] **Step 3:** Implement; get the inner SVG markup of each icon from `npm pack lucide-static` (extract into a scratch dir, not the repo) and store it as strings; render with `[innerHTML]` through `DomSanitizer.bypassSecurityTrustHtml` (constant, trusted strings only). Header comment in `icons.ts`: source, version, ISC licence text.
- [ ] **Step 4:** Run the spec — PASS.
- [ ] **Step 5: Commit** — "Add a Lucide icon component"

### Task 2: PanelService and the popover bridge

**Files:**
- Create: `src/app/core/services/panel.service.ts`, `panel.service.spec.ts`
- Modify: `src/app/core/services/popover.service.ts`, `popover.service.spec.ts` (create if missing)

**Interfaces:**
- Produces:
  ```ts
  export type ToolId = 'held' | 'dice' | 'rolls' | 'sounds' | 'notes';
  export type PanelContent =
    | { kind: 'tool'; tool: ToolId; title: string }
    | { kind: 'popover'; title: string; component: Type<unknown>; props: unknown };
  class PanelService {
    readonly content: Signal<PanelContent | null>;
    readonly isOpen: Signal<boolean>;
    readonly activeTool: Signal<ToolId | null>;
    openTool(tool: ToolId): void;            // same tool again closes; 'notes' delegates to openPopover('Neue Notiz', EditNoteComponent)
    openPopover(title: string, component: Type<unknown>, props?: unknown): boolean; // false (and console.error) if a popover is already open
    close(): void;
  }
  ```
  Tool titles: Held, Würfeln, Würfe, Sounds. `PanelService` closes an open **popover** when `gmUserId(user)` changes after the first value (same `pairwise` logic as `PopoverComponent` today); tools stay.
- `PopoverService` keeps `showPopover(title, component, props)`, `dismissPopover()`, `isPopoverVisible$: BehaviorSubject<boolean>`, `popoverTitle$: BehaviorSubject<string>`, `popoverComponent$`; `showPopover` → `panel.openPopover`, `dismissPopover` → `panel.close()` only if the panel shows a popover; the two subjects follow `panel.content` (via `toObservable`/`effect`).
- `openTool('notes')` imports `EditNoteComponent` directly (declared in the lazy `NotesModule`; a non-standalone component carries its module's compilation scope, so `createComponent` works from core, as `PopoverComponent` does today). This pulls the note form into the main bundle; acceptable (small), and the only way to open it synchronously.

- [ ] **Step 1: Failing specs (`panel.service.spec.ts`):**
  - `openTool('dice')` → `content()` is `{kind:'tool', tool:'dice', title:'Würfeln'}`, `activeTool()` `'dice'`.
  - `openTool('dice')` twice → `content()` null.
  - `openTool('rolls')` after `'dice'` → shows rolls.
  - `openPopover('X', Dummy, {a:1})` replaces a tool; returns true.
  - `openPopover` while a popover is open → returns false, content unchanged, `console.error` called.
  - `close()` → null.
  - A popover is closed when the GM id changes (`user$` emits GM, then non-GM); a tool is not.
  - `openTool('notes')` → popover with title `'Neue Notiz'` and component `EditNoteComponent`.
- [ ] **Step 2: Failing specs (`popover.service.spec.ts`):** `showPopover` makes `isPopoverVisible$.value` true and `popoverTitle$.value` the title and `panel.content()` a popover; `dismissPopover` → false / `''` / null; `dismissPopover` while a tool is open leaves the tool.
- [ ] **Step 3:** Run both — FAIL.
- [ ] **Step 4:** Implement.
- [ ] **Step 5:** Run both — PASS; run the whole suite (popover mocks elsewhere must still pass).
- [ ] **Step 6: Commit** — "Add PanelService and route popovers into it"

### Task 3: Live session service

**Files:**
- Create: `src/app/core/services/live-session.service.ts`, `live-session.service.spec.ts`

**Interfaces:**
- Produces: `LiveSessionService.live: Signal<{ flowId: string; title: string } | null>`. Watches with `realtime.watch('beat_sessions', q => q.select('flow_id, started_at, flows(title)').is('paused_at', null).order('started_at', { ascending: false }).limit(1), 'live-session', ['beat_sessions'])`; only subscribes while the user is a GM (`auth.user$` → `isGM`), else `null` (players have no read access; avoid pointless channels).
- Consumes: `RealtimeService.watch(table, queryFn, cacheKey, triggerTables)`.

- [ ] **Step 1: Failing specs** (mock `RealtimeService` and `AuthService` per `supabase-test-helpers.ts`): GM + one row `{flow_id:'f1', flows:{title:'Tag 6'}}` → `live()` = `{flowId:'f1', title:'Tag 6'}`; GM + `[]` → null; player → null and `watch` not called; title null → `'Session'`.
- [ ] **Step 2:** Run — FAIL. **Step 3:** Implement. **Step 4:** Run — PASS.
- [ ] **Step 5: Commit** — "Add LiveSessionService for the running story-beat session"

### Task 4: Grouped navigation

**Files:**
- Modify: `src/app/core/services/navigation.service.ts` (+ spec), `src/app/testing/supabase-test-helpers.ts` if its NavigationService mock needs the new member

**Interfaces:**
- Produces: `NavigationService.groups$: Observable<NavGroup[]>` with `interface NavEntry { label: string; link: string; icon: IconName; gmOnly?: boolean }`, `interface NavGroup { label: string; entries: NavEntry[]; gmOnly?: boolean }`; GM-only entries/groups filtered for players (from `auth.user$`). Groups and entries exactly as in the spec ("Nav rail"). `PHONE_TABS: NavEntry[]` = Übersicht, Kampf, Personen (+ the Held tool and Mehr handled by the shell). Keeps `pageLabel$`, `showBackButton$`, `setPageLabel()`, `navigateBack()`; the old flat `navigation`/FontAwesome icons are removed once the footer is gone (Task 9).

- [ ] **Step 1: Failing specs:** player sees groups Spieltisch, Welt, Werkzeuge (no Spielleitung); GM sees four groups and Spielleitung has Gegner `/enemies`, Entwürfe `/drafts`; Welt is Personen, Orte, Abenteuer, Galerie, Projekte in that order.
- [ ] **Step 2–4:** FAIL → implement → PASS.
- [ ] **Step 5: Commit** — "Group the navigation for the nav rail"

### Task 5: AppShellComponent (structure and behaviour)

**Files:**
- Create: `src/app/core/components/app-shell/app-shell.component.{ts,html,spec.ts}`, `src/app/core/components/panel/panel.component.{ts,html,spec.ts}`
- Modify: `src/app/core/core.module.ts` (import standalone shell and panel; export shell), `src/app/app.component.html` / `.ts` / `.spec.ts` (render `<app-shell>` + `<app-toast>` only)

**Interfaces:**
- Consumes: `PanelService`, `NavigationService.groups$`, `pageLabel$`, `showBackButton$`, `navigateBack()`, `LiveSessionService.live`, `AuthService.isLoggedIn()` / `user$`, `CampaignService.getCampaignInfo()` (name), `IconComponent`.
- `PanelComponent` (`app-panel`): header with title (`te-section`) and close `te-icon` (`aria-label="Schließen"`); for `kind:'tool'` renders the tool via `@switch`: held = `app-person-selector` + AP block + `app-stats` (logic moved from `SidebarComponent`), dice = `app-quick-dice [type]=6 [amount]=10`, `app-quick-dice [type]=20 [amount]=3`, `app-hit-location-die`, rolls = `app-recent-rolls`, sounds = `app-audio-player-list`; for `kind:'popover'` creates the component in a `ViewContainerRef` (`clear()` first), sets `props`, subscribes to `dismissPopover` → `panel.close()`; Escape → `panel.close()`.
- Shell template regions (class names are the styling contract for Task 6): `.shell` (grid; `.shell--bare` when logged out or on `/auth*`), `.shell__rail` (campaign name, groups, account block: user name, Einstellungen (GM), Abmelden → `/auth/logout`), `.shell__top` (menu button, campaign name, tool buttons), `.shell__main` (Live chip `.shell__live`, title line `.shell__title`, `<router-outlet>`), `.shell__panel` (`<app-panel>` when `panel.isOpen()`; scrim `.shell__scrim` that closes it), `.shell__tools` (tool buttons `te-tool` with `aria-pressed`), `.shell__tabs` (Übersicht, Kampf, Personen as links, Held and Mehr as buttons), `.shell__more` (sheet: remaining nav, tools, account; open state is a signal in the shell). Sounds shown only when `environment.tenantData[environment.tenant].audioFiles?.length`. The nav sheet on tablet/phone (menu button) reuses the rail markup by toggling `.shell--nav-open` — not a second copy.
- Live chip: `<a class="shell__live" [routerLink]="['/flow', live.flowId]">Live · {{live.title}} — zurück zum Ablauf</a>`, hidden when the URL is `/flow/<that id>`; `alert` dot on the Sessions entry while live.

- [ ] **Step 1: Failing specs (`app-shell.component.spec.ts`)**, with mocked services and `RouterTestingModule`:
  - logged in as player: renders groups Spieltisch/Welt/Werkzeuge, no "Gegner"; tool buttons Held, Würfeln, Würfe, Notizen; no Suche.
  - GM: "Entwürfe" and "Einstellungen" present.
  - clicking Würfeln calls `panel.openTool('dice')`; its button gets `aria-pressed="true"` when `activeTool()` is `'dice'`.
  - logged out → `.shell--bare`, no `.shell__rail`, `.shell__tools`, `.shell__tabs`.
  - route `/auth/logout` → bare.
  - live `{flowId:'f1', title:'Tag 6'}` → chip text contains "Live · Tag 6" and links to `/flow/f1`; on `/flow/f1` no chip.
  - title line shows `pageLabel$` and a back button only when `showBackButton$` is true.
- [ ] **Step 2: Failing specs (`panel.component.spec.ts`):** popover content creates the dummy component with its `props`; emitting the dummy's `dismissPopover` calls `panel.close()`; tool `'rolls'` renders `app-recent-rolls` (with `NO_ERRORS_SCHEMA`); Escape closes; navigation (router `navigate`) does not close the panel.
- [ ] **Step 3:** Run — FAIL. **Step 4:** Implement (unstyled is fine here). **Step 5:** Run the two specs, then the whole suite — PASS.
- [ ] **Step 6: Commit** — "Add the app shell and the right panel"

### Task 6: Shell styles (desktop, tablet, phone)

**Files:**
- Create: `src/app/core/components/app-shell/app-shell.component.scss`, `src/app/core/components/panel/panel.component.scss`

- [ ] **Step 1:** Desktop (`@include desktop`): grid `rail | main | panel? | tools`, full height; rail, main and panel `@include glass-pane` (content 46 px below the top), tools a plain glass strip; top bar, tabs, scrim and more-sheet hidden. Rail per the spec (Spectral campaign name in `accent`, `te-label` group headings with `ornament-hair` line, entries with icon, active `surface-active` + 3 px `accent` inner edge via `routerLinkActive`, account block at the bottom). Live chip `alert-tint` pill with `alert` dot. Title line `te-page` with back `te-icon`.
- [ ] **Step 2:** Tablet (`@include tablet`): rail and tool strip hidden; top bar sticky 56 px (menu, campaign name, tool buttons) with only the crest ornament below it (no corners: panes use `glass-pane(false)` here or the ornament is hidden); panel as a 430 px side sheet over the main pane with a scrim; `.shell--nav-open` shows the rail as a sheet from the left.
- [ ] **Step 3:** Phone (`@include phone`): top bar without tool buttons; tabs sticky 64 px at the bottom (accent for the current one); panel and more-sheet as bottom sheets (max 80 %, 16 px top radius, grab handle); targets ≥ 40 px.
- [ ] **Step 4:** Sheets animate briefly (≤ 200 ms), none under `prefers-reduced-motion`.
- [ ] **Step 5:** `ng build`; browser check with `ng serve` at 1440, 900 and 390 px wide (IDE browser resize): `/dev/ui` and `/auth` render; logged-in pages need the user's check (note in the PR). Also check with `NG_APP_TENANT=tde5` that panes show no ornaments.
- [ ] **Step 6: Commit** — "Style the app shell for desktop, tablet and phone"

### Task 7: Login

**Files:**
- Modify: `src/app/auth/components/login/login.component.{html,scss,ts,spec.ts}`, `src/app/core/services/auth.service.ts` (+ spec)

**Interfaces:**
- Produces: `AuthService.login(email, password): Promise<'ok' | 'invalid' | 'failed'>` (`invalid` when Supabase returns `invalid_credentials` / status 400, `failed` for anything else; navigation on `ok` unchanged).
- Login copy: title = campaign name (Spectral, accent), fields "E-Mail", "Passwort", errors "E-Mail oder Passwort stimmen nicht." / "Anmelden hat nicht geklappt. Versuch es gleich noch einmal." in `te-error role="alert"` directly above `te-btn te-btn--primary` "Anmelden" (disabled while the form is invalid or a login runs), then "Passwort vergessen? Die Spielleitung setzt dir ein neues." Drop `setPageLabel('Login')` (no title line on bare pages).

- [ ] **Step 1: Failing specs:** `AuthService.login` resolves `'invalid'` for an `invalid_credentials` error, `'failed'` for a network error, `'ok'` and navigates otherwise. `LoginComponent` shows the invalid message after `'invalid'`, the failed message after `'failed'`, no `te-error` before any attempt.
- [ ] **Step 2–4:** FAIL → implement (pane: `@include glass-pane`, centred, max 26rem) → PASS.
- [ ] **Step 5: Commit** — "Redesign the login with error messages"

### Task 8: Toast

**Files:**
- Modify: `src/app/core/components/toast/toast.component.{html,scss}` (+ spec if markup assertions change)

- [ ] **Step 1:** Restyle: fixed bottom centre (above the phone tabs: `bottom: calc(64px + var(--space-3))` under `@include phone`), stacked column with the newest at the bottom, `surface-raised` with a 3 px `alert` left edge, `te-small` text, link as gold `te-btn--ghost te-btn--sm`-like text link, close `te-icon` with `<app-icon name="x">` and `aria-label="Schließen"`. Keep `role="status"`.
- [ ] **Step 2:** Existing toast spec passes (adjust selectors only if they targeted removed classes). `ng build`.
- [ ] **Step 3: Commit** — "Restyle toasts for the new shell"

### Task 9: Remove the old frame, docs, final checks

**Files:**
- Delete: `src/app/core/components/{header,sidebar,footer}/`, `src/app/shared/components/popover/` (frame; keep `PopoverChild` in `shared/models`)
- Modify: `core.module.ts`, `shared.module.ts`, `navigation.service.ts` (drop the flat list, FontAwesome nav icons and `navigation$` if unused), `config.service.ts` (drop sidebar state and its localStorage key if nothing reads it), `src/app/app.component.scss` (drop `.popover-open`, `legacy-wide` use), `src/app/shared/components/popover/popover.component.scss` (deleted with the component), `src/scss/_breakpoints.scss` (drop `legacy-wide`), `CLAUDE.md` (Component patterns: popovers open in the right panel via `PanelService`; Module organization: shell; Core services: `PanelService`, `LiveSessionService`; test count), `.claude/skills/UX-DESIGN-GUIDE.md` (shell section: where tools and panel live)

- [ ] **Step 1:** Delete and clean up; `grep -rn "app-header\|app-sidebar\|app-footer\|app-popover\|legacy-wide\|sidebarOpen" src` prints nothing.
- [ ] **Step 2:** `npx tsc --noEmit -p tsconfig.app.json`, `ng test --watch=false --browsers=ChromeHeadless`, `ng build`, `ng build --configuration=production` — all pass.
- [ ] **Step 3:** Docs.
- [ ] **Step 4: Commit** — "Remove the old header, sidebar, footer and popover frame"; push; hand the user `https://github.com/call1800messiah/The-Eighth/compare/redesign...redesign-2-shell` and the reminder to check the base is `redesign`.
