# Redesign 5: Session flow, lookup panel and sessions list — design

Issue #112, milestone "UI redesign", branch `redesign-112-session-flow`, one PR into `redesign`. Builds on the shell (#109), the shared components (#110) and the person page (#111).

Boards: "A3 · Messing und Glas" (flow and spotlight bar), "Panel · Treffer", "Panel · Eintrag mit Spur", "Sessions · Liste". A2 is superseded: no "Jetzt" marker, no "eingeklappt" text, quests violet.

## Intent

The GM runs the evening from one scrolling document and looks up everything else beside it, without losing their place.

## Goals

- The flow shows several items open at once, each as a reading view whose texts can be corrected in place.
- Suche (Ctrl+K) finds people, places, quests, notes, enemies and rules from every page, and adds them to the flow.
- Mention links open in the panel instead of navigating.
- The sessions list shows the next session as a card and every other session as a row.
- The old flow styles and the "Element hinzufügen" dialog are gone.

## Non-goals

- Converting the place, quest and notes pages (#118, #119).
- Rolling values from the flow or lookup panel: "Seite öffnen" or Held.
- Combat inside the flow, music in the panel, "Zuletzt nachgeschlagen".
- New tables or migrations.

## Decisions

| Question | Decision | By |
| --- | --- | --- |
| Content of an open flow item | Reading view; info entries and notes editable in place in the flow, read-only in the panel | user |
| Delivery | One PR | user |
| Target of "In den Ablauf" | The flow on screen, else the running session, else the next session. The panel names the target above the buttons when it is not on screen | user |
| Adding existing items | Suche replaces the dialog, so items are added one at a time. After Ctrl+Enter the search stays open for the next one | user |
| Logging a beat | Clicking a portrait still asks for the kind first, because the kinds are recorded | user |
| Open items | Collapsed at first, then remembered per flow on this device, with "Alle ausklappen" and "Alle einklappen" | user |
| Next session | The earliest session dated today or later | user |

## Design

### Reading view

`ui-entity-view` (`shared/ui/entity-view/`), used by the flow and the panel. Inputs: type, id, `editable`.

| Type | Shows |
| --- | --- |
| Person | portrait, title and profession, the facts of the person page, relatives, info entries by category |
| Place | cover, type, part of, inhabitants, info entries |
| Quest | type, part of, description, sub-quests, info entries |
| Note | category, content |
| Enemy | the shared `app-stat-block` (GM only) |

- Rules keep `RuleCardComponent`.
- Access follows the person page: the `viewTitle`, `viewLocation` and `viewAncestry` flags and `visibleName` apply here too. The checks are shared, not copied.
- Every entry is shown in full; empty categories are not shown.
- Info categories are always in one column. With two, opening the docked panel moved the right column below the left one, away from whoever was reading it.
- `editable` turns on `ui-info-widget` editing and `ui-info-add`, and for notes a pencil that opens title, category and text in place.
- "Erwähnt in" appears in the panel only.

### Realtime channels

The server allows about 100 channels per connection, and the largest existing flow has 31 items. `DataService.getInfos()` and backlinks open one channel each per entity, so a fully opened flow would use about 60.

The flow therefore loads the info entries of all its entities through **one** watch and hands them to the reading views. The panel, which shows one entry at a time, uses the per-entity watches.

### Session flow

- Header: "Sessions" as a back link, title in `te-page`, date. GM: "Neue Notiz", "Hinzufügen" (opens Suche), and a pencil that edits title and date in place.
- Item: type edge, tinted badge (Notiz, Person, Abenteuer, Ort), `te-entry` title, "Seite öffnen", remove, drag handle, chevron. The header is a button with `aria-expanded`.
- Dragging as today: GM only, and only while unfiltered. The text filter stays.
- An item whose entity is deleted or hidden: the GM sees it as "Unbekanntes Element" and can remove it; players do not see it.
- An item with an entry being edited cannot be collapsed until the edit is saved or cancelled.

### Spotlight bar

Replaces the look of `StoryBeatBarComponent`; its service and clock are unchanged. Portrait 56 px, first name, minutes since the last beat, 5 px idle bar in `teal`, then `alert` with a ring once overdue. Clock, start or stop, and settings at the right. GM only. Wraps on tablets and scrolls sideways on phones.

### Lookup panel

- New tool **Suche**, first in the strip, for everyone. Ctrl+K (Cmd+K on a Mac) opens it and focuses the field, also from inside a text field.
- Searches names first, then the visible detail (profession, rule type) and note texts, through `MentionService.getTargets()` plus the rules. Rows and results are scoped by RLS; players get no enemies.
- Chips: Alle with the count, then each type that has hits. Results grouped by type, first hit preselected. ↑ ↓ select, Enter opens, Ctrl+Enter adds to the flow, Escape closes.
- An opened entry has a back button and the trail ("7 Treffer › Tajura › Meral"). Actions at the bottom: "In den Ablauf" (GM, and only for the four flow types) and "Seite öffnen". An entry that is already in the target flow says "Im Ablauf".
- Suche is an ordinary panel tool (`'search'`). `LookupService` holds query, chip and trail, so they survive navigating, other tools and a form opened from the panel; they are forgotten when the user or the GM role changes.
- An empty search shows only a hint.
- While a changed form is open, lookups are refused with a toast, as tools are today.

### Links inside texts

A plain click on a mention in `MarkdownComponent` opens the entry in the panel on every page; inside the panel it extends the trail. Ctrl, Cmd or middle click opens the page as before. In the lightbox, which covers the panel, a mention still goes to the page. Mentions of hidden or deleted targets stay as they are.

### Sessions list

- Header with text filter and "Neue Session" (GM).
- Next session as a card: date tile, title, counts by type, "Ablauf öffnen", and for the GM "Session starten".
- Counts include only what the viewer can see, so a player does not learn how much is hidden.
- All other sessions as rows, newest first, grouped by year: date, title, counts in the type colours with singular and plural, access indicator. Sessions planned after the next one are listed above the past ones.
- Players see the sessions shared with them, without start buttons.

### Single-campaign assumptions

The running session (`LiveSessionService`), the next session and the targets of Suche are looked up across the whole database. Multi-campaign support must scope all three to the current campaign, and the remembered filter in localStorage too.

## Constraints

- Tokens and `te-*` classes only; usable at 16 and 18 px text size, and in both tenants.
- Shell, panel and `AppComponent` stay `Eager`.
- Before the PR: `npx tsc --noEmit -p tsconfig.app.json`, the full test suite, `ng build`.

## Acceptance

- An existing session flow is fully usable: checked with the 31-item flow and all items open, as GM and as player.
- Looking something up never changes the flow's scroll position or its open items.
- No `.btn`, `.form-group` or old variables left in `src/app/flow` and `src/app/story-beats`.
- Specs for the trail, the target of "In den Ablauf", keyboard selection, the shared info watch, link clicks, access flags in the reading view, and the choice of the next session.

## Order of work

1. Reading view and the shared info watch.
2. Suche, trail and links.
3. Flow page and spotlight bar.
4. Sessions list.
5. Remove old code, update `CLAUDE.md` and `/dev/ui`, run all checks.
