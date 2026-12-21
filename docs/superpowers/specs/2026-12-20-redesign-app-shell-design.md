# Redesign 2: App shell — design

Issue #109, milestone "UI redesign", branch `redesign`. Builds on step 1 (#107: tokens, breakpoints, `glass-pane`, `te-*` controls).

## Intent

Replace the phone-first frame (header, sidebar, footer with overlay menus) with the redesigned frame: nav rail · main pane · right panel · tool strip on laptops, and one responsive variant of the same shell for tablets and phones. Every existing page and every popover must keep working inside it, because pages are converted one by one in later steps.

## Goals

- `AppShellComponent` replaces `app-header`, `app-sidebar` and `app-footer`.
- One right panel (`PanelService`) that holds one thing at a time: a tool or a popover form. It stays open while navigating.
- `PopoverService.showPopover()` opens in the panel; its 37 callers stay unchanged.
- Live chip on every page while a story-beat session runs.
- Login as one ornamented pane; toasts restyled.
- Specs for the shell, `PanelService` and the popover bridge.

## Non-goals

- Lookup / search (step 5, #112): the Suche tool is not shown in this step.
- The new Held panel (step 4, #111): Held shows today's sidebar (person selector + stats).
- Page headers inside pages (PageHeader, step 3+): old pages get a slim title line from the shell.
- Campaign switcher (multi-campaign plan), Profil page, player settings (step 9).
- Two panels side by side on very wide screens.

## Anti-goals

- Two shells or duplicated templates per device: one component, styled per breakpoint (user's rule: never duplicate code when styling can do it).
- Changing any of the 37 popover callers or their edit components.
- A page or popover that worked before and does not work in the new shell.
- Tailwind or any CSS framework; colours outside the tokens.

## Approaches

1. **One responsive shell** — one `AppShellComponent`; CSS at the tablet (700 px) and desktop (1100 px) edges decides which parts show and how the panel sits (docked, overlay, bottom sheet). `PanelService` holds the state; `PopoverService` delegates to it. **Chosen** (user): one set of state and specs, no duplicated wiring.
2. Two shells (desktop / mobile) switched by `matchMedia` — simpler templates, but nav, panel and Live chip wiring twice, and a full rebuild on rotation. Rejected: duplication.
3. Panel and sheets as Angular CDK overlays — free focus trap and backdrop, but the docked laptop panel is part of the layout, not an overlay. Rejected.

**Icons:** a small `<app-icon name="…">` with inline Lucide SVGs (ISC licence, noted in the third-party licences), stroke 2, `currentColor`. Old pages keep FontAwesome. (User agreed.)

## Design

### Layout

One template, grid areas switched by breakpoint mixins (`desktop`, `tablet`, `phone` from step 1):

| | Desktop (≥ 1100 px) | Tablet (700–1100 px) | Phone (< 700 px) |
| --- | --- | --- | --- |
| Nav | rail (`--rail-width`), glass pane with ornament | top bar menu button opens the nav as a sheet from the left | top bar menu button / "Mehr" tab |
| Top bar | hidden | sticky 56 px: menu, campaign name, tool buttons; crest under it | sticky 56 px: menu, campaign name; crest under it |
| Tool strip | right edge (`--toolstrip-width`), glass pane | tool buttons in the top bar | Held tab; other tools under "Mehr" |
| Panel | docked between main and tool strip (`--panel-width`), glass pane with ornament | side sheet 430 px over the main pane | bottom sheet, max 80 % height, grab handle |
| Tabs | hidden | hidden | sticky 64 px: Übersicht, Kampf, Personen, Held, Mehr |
| Ornament | corners and crests on rail, main and panel panes | crest under the top bar only | crest under the top bar only |

On phones the **Held** tab opens the Held tool in the bottom sheet, and **Mehr** opens a sheet with the nav groups not in the tabs (Sessions, Orte, Abenteuer, Galerie, Projekte, Notizen, Inventar, Regeln, Achievements, Spielleitung), then the tools Würfeln, Würfe, Sounds, Notizen, then the account block. (Builder's call, from the MobileShell notes.)

The page itself does not scroll: the main pane, rail and panel scroll on their own (as today with `height: 100dvh`).

### Nav rail

- Top: campaign name in Spectral (`te-title`-ish size per the design, accent colour), from `CampaignService.getCampaignInfo()`; plain text.
- Groups with `te-label` headings and an `ornament-hair` line below:
  - **Spieltisch:** Übersicht `/overview`, Sessions `/flow`, Kampf `/combat`
  - **Welt:** Personen `/people`, Orte `/places`, Abenteuer `/quests`, Galerie `/gallery`, Projekte `/projects`
  - **Werkzeuge:** Notizen `/notes`, Inventar `/inventory`, Regeln `/rules`, Achievements `/achievements`
  - **Spielleitung** (GM only): Gegner `/enemies`, Entwürfe `/drafts`
- Entries are `routerLink`s with an icon; active (`routerLinkActive`, prefix match) gets `surface-active` and a 3 px `accent` inner edge. A running session puts an `alert` dot beside Sessions.
- Bottom: account block with the user's name, Einstellungen `/settings` (GM only until step 9), Abmelden (existing logout). No Profil and no campaign switcher yet.
- Nav data moves from `NavigationService.navigation` (flat list with FontAwesome icons) to a grouped list with icon names; `NavigationService` keeps `pageLabel$`, `setPageLabel()` and the back link, which the title line uses.

### Title line (old pages)

At the top of the main pane: back button (when `setPageLabel` gave a back link) and the page label in `te-page`. It replaces `app-header` and goes away page by page as pages get their own header.

### Tool strip and panel

Tools (desktop strip, tablet top bar, phone tabs/Mehr), each `te-tool` with `aria-pressed` while its content is in the panel:

| Tool | Panel content | Who |
| --- | --- | --- |
| Held | today's sidebar: `app-person-selector`, AP block, `app-stats` | everyone |
| Würfeln | `app-quick-dice` ×2 (W6 ×10, W20 ×3) and `app-hit-location-die`, as in the footer today | everyone |
| Würfe | `app-recent-rolls` | everyone |
| Sounds | `app-audio-player-list` | where the footer shows it today (`hasAudio`) |
| Notizen | `showPopover('Neue Notiz', EditNoteComponent)`: the existing note form; saved like every note, private by default (no access rows; GMs see all notes, as today) | everyone |

`PanelService` (core, `providedIn: 'root'`), signal-based:

- `content: Signal<PanelContent | null>` with `PanelContent = { kind: 'tool'; tool: ToolId; title: string } | { kind: 'popover'; title: string; component: Type<unknown>; props: unknown }`.
- `openTool(tool)`: toggles — the same tool again closes the panel; another tool replaces the content.
- `openPopover(title, component, props)` and `close()`.
- Navigation does not close the panel.
- A popover form replaces whatever the panel shows. When it closes (its `dismissPopover` output or `close()`), the panel closes (it does not return to the previous tool).
- Escape closes the panel; on tablet and phone a tap on the scrim outside the sheet does too.

`PopoverService` keeps its public API (`showPopover`, `dismissPopover`, `isPopoverVisible$`, `popoverTitle$`, `popoverComponent$`) and delegates to `PanelService`, so callers and specs that mock it stay valid. The "only one popover at a time" guard keeps its behaviour (error log, ignore). The panel renders a popover component with the existing `appPopoverHost` mechanism: create the component, set `props`, subscribe to `dismissPopover`. The old `app-popover` component and its `.popover-open` padding / `legacy-wide` docking are removed.

### Live chip

GM only in effect (`beat_sessions` is GM-only by RLS). A `LiveSessionService` watches `beat_sessions` with `paused_at IS NULL` (realtime, table already in the publication), embedding the flow title. If several run, the one started last counts. While one exists, the main pane shows at the top: `alert-tint` chip with an `alert` dot, "Live · <flow title> — zurück zum Ablauf", linking to `/flow/<flow_id>`; hidden on that flow's own page. The same signal drives the dot beside Sessions.

### Login

`/auth` routes render without rail, tool strip, tabs or title line. The login is one glass pane with the four ornaments, centred: campaign name in Spectral gold, E-Mail and Passwort as `te-field`s, the error (`te-error`, `role="alert"`) directly above the button, `te-btn--primary` "Anmelden", and the line "Passwort vergessen? Die Spielleitung setzt dir ein neues." `AuthService.login()` returns the error instead of only logging it; wrong credentials show "E-Mail oder Passwort stimmen nicht.", anything else "Anmelden hat nicht geklappt. Versuch es gleich noch einmal."

### Toast

Bottom centre, stacked with the newest at the bottom, 6 s (already the default), × to close, gold action link, warm (`alert`) left edge, `role="status"`. `ToastService` is unchanged.

### Removed

`HeaderComponent`, `SidebarComponent`, `FooterComponent` (and their specs), `PopoverComponent`'s frame (the host directive stays), `ConfigService` sidebar state if nothing else reads it, the `legacy-wide` mixin.

## Constraints

- PR into `redesign`. Before it: `npx tsc --noEmit -p tsconfig.app.json`, `ng test --watch=false --browsers=ChromeHeadless`, `ng build`.
- Specs for `AppShellComponent`, `PanelService`, the popover bridge, `LiveSessionService`, login errors.
- No new tables or migrations.
- `tde5` keeps working (no ornament set: panes show only their glass edges).

## Left to the builder

- Exact Lucide icon per entry (stroke line icons, one per nav entry and tool).
- Animation of sheets (short, respecting `prefers-reduced-motion`).
- Focus handling when the panel opens (focus its heading) and closes (back to the tool button).
- How the old `ConfigService.sidebarOpen$` callers are cleaned up.
