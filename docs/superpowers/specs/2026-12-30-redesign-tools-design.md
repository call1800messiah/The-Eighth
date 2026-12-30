# Redesign 8: Notes, inventory, projects, achievements, rules and drafts

Issue #119. Part of the UI redesign (branch `redesign`).

## Intent

Six pages that share one job: a list the table looks something up in and changes in passing. The old ones opened a form in the panel for every change, even one potion less. This step gives them one page pattern and lets most changes happen where the thing stands.

## Goals

- One header (title, filter, primary button), chips where a list has groups, cards in as many columns as the pane has room for.
- Notes, items, projects and achievements are edited in place; the panel form is for new ones only.
- Amounts change with one click, points from the table with one number.
- Single-column pages on phones.

## Non-goals

- No migration, and no change to who may read or write what.
- The "Probe" button on projects (#120), and what the rule edit form gains with #121 (attribute dropdowns, category suggestions, deleting, the data cleanup). The form only got the new look.
- No deleting of projects and achievements in the app, as before.
- No sharing of inventory items in the app, as before.

## Decisions

| Question | Decision |
|---|---|
| Who sees pencil, − and +? | Whom RLS lets write: the owner and GMs; for achievements only GMs, as before. |
| What if something being edited changes or is deleted elsewhere? | The card stays as it was when the edit began, through filters too (`EditedItems`). Saving then writes the typed text, or says that it was not saved. |
| What about quick clicks on +? | They add up at once and are saved one after the other, so an older amount never arrives last. A failed save goes back to the stored amount with a toast. |
| Where are − and +? | On hover, always visible on touch tablets, not on phones: there they left no room for the name, and tapping the amount does the same. |
| May an amount be 0? | Yes. − stops there and the name goes grey; deleting is a step of its own in the form. The board's "…" menu became the pencil, which holds both. |
| Who is a carrier? | Free text, as before, trimmed: "Thalio " and "Thalio" are one block. A portrait shows when the viewer sees a person with that full or first name, a player character before others; else a box. |
| When is a project finished? | When every check has its points. A project without points to gather is open; the old list treated it as finished. |
| Where do points from the table go? | "+ TaP*" writes that requirement only, not the whole project. A negative number takes back a wrong entry; points never fall below 0. |
| Is a quote's text touched? | No. The quote card only sets it in italics; what was typed is what shows. |
| Which notes load images? | Those that have any. One watch asks for all of them, because a search per card would be one request per note. |
| Where does a rule open? | In the panel, through Suche. `/rules?rule=<id>` opens it over the list instead of replacing the list. |
| How large are achievements? | The medal is 110 px and a card at least 360 px wide, so a laptop shows two columns instead of the board's three with a small medal. On phones the text sits below the medal, over the whole width. |
| Whose are "meine Charaktere"? | Every person the viewer owns, as in Held. |
| How are drafts discarded? | With a second click on the same button instead of a browser dialog, like everywhere else in the redesign. |

## Design

**Shared.** The mixins `tool-page`, `tool-card`, `tool-card-head`, `tool-section`, `tool-linked` and `tool-form` in `src/scss/_entity-page.scss`; `ui-filter-chips`; `EditedItems` (cards being edited), `linkedItem()` (`?note=`, `?achievement=`: mark, scroll, clear the filter for this visit) and `int4()` in `shared/utils/`. Columns follow the pane by container query, so the docked panel is taken into account.

**Pure logic.** `carrierBlocks()` (`inventory/carriers.ts`) and `projectProgress()` (`projects/progress.ts`).

**Fields.** Every `te-input` has `color-scheme: dark`, so the browser's spinner and calendar icons are readable.

## Single-campaign assumption

The lists show everything the viewer can see, and carriers are matched by name against all visible people. Multi-campaign support must scope the queries, the carrier and category suggestions and the matching by campaign.
