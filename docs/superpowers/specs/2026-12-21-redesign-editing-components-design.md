# Redesign 3b: Editing components — design

Issue #110 (part 2 of 3), milestone "UI redesign", branch `redesign`. Builds on 3a (`ui-access`, `AccessStateService`, `shared/ui/` conventions).

## Intent

The building blocks that change data, built once before the pages: info entries edited in place, access for several images at once, choosing an entity's portrait or title image, and energies. Like 3a, they are tested and shown on `/dev/ui`, and wired into pages in steps 4–9.

## Goals

- `ui-info-widget`: one widget per info category; each entry shown in full with its own `ui-access`; tapping an entry edits it in place with the rich-text editor and its own Abbrechen / Speichern; + adds an entry to the category. Empty categories are hidden (the page decides which categories exist, see below).
- `ui-access-popover`: access for several items (images) at once: one row per member with a tri-state checkbox and "n von m"; Allen geben / Niemandem; Übernehmen writes one change for all items, in one transaction.
- `ui-image-picker`: choose an entity's portrait, banner or title image (cover) in the right panel; images tagged with the entity first; the current one ringed; "Neues Bild hochladen" uploads tagged with the entity.
- `ui-energy-bar`: an energy (LeP, AuP, AsP, KaP, ErP) with current / max, − / +, quick entry ("−7", "+3", "12") with preview, over-max and below-zero overlays; an edit mode for current, max, remove, and "+ Energie hinzufügen".
- Migration 038: `change_entities_access(p_entity_type, p_entity_ids, p_grant, p_revoke)`, one transaction, with a database test.

## Non-goals

- Wiring into pages (InfoWidget on person/place/quest pages, AccessPopover in the gallery selection bar, ImagePicker on the person page, EnergyBar in the Held panel and on combat cards): steps 4–7.
- The combat map picker: it keeps its own component (it also sets the fight's place) until the combat step.
- Deleting old components (info-box, edit-info, bar, bar-attributes, edit-attribute).
- New permission flags: the design's `editHitPoints` / `editStats` do not exist; the components take booleans the page computes.

## Anti-goals

- A partial access change (some selected items changed, others not).
- Losing typed text: an entry being edited keeps its text until Speichern or Abbrechen; tapping another entry does not discard it silently.
- Private data in anything pushed (standing rule).

## Approaches

- **Bulk access: one database function vs. one call per item.** Per-item calls need no migration but make n requests and can leave a selection half changed. **Chosen (user): a database function** that applies each item's new list through the existing `set_entity_access()` in one transaction, so display-image mirroring and the access rules stay in one place.
- **Saving: components save themselves vs. report changes to the page.** InfoWidget and ImagePicker save themselves through existing services (`DataService.storeInfo`, `ImageService.setDisplayImage`, uploads), as the old edit forms do, so a page only places them. EnergyBar reports changes (`valueChange`, `maxChange`, `remove`, `add`) because the same bar saves through `PeopleService` on a person and `CombatService` on a fighter. AccessPopover saves through `AccessStateService.changeMany()` and reports `closed`.

## Design

Conventions as 3a: `src/app/shared/ui/<name>/`, standalone, OnPush, signal inputs/outputs, `Ui<Name>Component`, exported by SharedModule, a spec each, a sample on `/dev/ui`. Styles on tokens; reference `docs/design/components/<Name>/` and `bundle.css` ("Info widget", "Access popover", "Image picker", "Energy bar").

1. **Migration 038 `change_entities_access`** (`supabase/migrations/038_change_entities_access.sql`):
   `change_entities_access(p_entity_type TEXT, p_entity_ids UUID[], p_grant UUID[], p_revoke UUID[]) RETURNS TEXT[]`, SECURITY INVOKER, `search_path = public, pg_temp`. For each distinct id: the new list = (users with a `document_access` row ∪ grant) − revoke; `set_entity_access(type, id, new list)`; collect the returned entity types. Returns the distinct union (for broadcasting). A user in both grant and revoke counts as revoked. Refused (an error, nothing changed) when RLS refuses any insert, as `set_entity_access` is. `REVOKE ALL … FROM PUBLIC, anon; GRANT EXECUTE … TO authenticated`. No assistant policy needed: the assistant may not write `document_access` (RESTRICTIVE). `COMMENT ON FUNCTION`. Test `supabase/tests/038_change_entities_access.test.sql`: GM grants to two images at once; revoke keeps others; a user in both lists ends revoked; a player who may not share one of the images changes nothing on any (whole call fails); display images of an entity follow (person with portrait, type `person`); return value. Applied on an existing database like 037 (additive; noted in CLAUDE.md).
2. **`AccessStateService`** gains `watchMany(entityType, ids): Observable<MemberAccess[]>` (`{ user: User; seen: number; total: number }` for every non-assistant, non-GM user, sorted by name; `seen` counts items with a row for the user or owned by the user; refetches like `watch`) and `changeMany(entityType, ids, grant, revoke): Promise<boolean>` (the RPC, then `broadcastAccessChange` per returned type).
3. **`ui-access-popover`** — inputs `entityType`, `ids`; output `closed: boolean` (true after saving). Rows: checkbox (`te-check` look, tri-state: ticked when `seen === total`, `indeterminate` + `aria-checked="mixed"` when between, empty at 0), `ui-avatar`, name, "n von m". A dash stays a dash until clicked; a click cycles to all / none. The GM appears as a ticked, disabled row ("Spielleitung sieht alles"); assistants never appear. Allen geben / Niemandem set every row. Übernehmen calls `changeMany` with the rows that changed (grant = set to all, revoke = set to none) and emits `closed(true)`; Abbrechen or Escape emits `closed(false)`. Shown on `/dev/ui` with a stubbed service.
4. **`ui-info-widget`** — inputs `title: string`, `infos: Info[]` (this category's), `collection: string`, `parentId: string`, `type: InfoType`, `canAdd = false`, `canEdit: (info) => boolean`. Each entry: `<app-markdown>` text, `ui-access` at the right; a tap on the text (where `canEdit`) turns that entry into `app-rich-text-editor` with Abbrechen / Speichern (saves through `DataService.storeInfo` with the same arguments as `EditInfoComponent`). + in the head (when `canAdd`) opens an empty editor at the end. One entry at a time: while one is being edited, tapping another does nothing (no silent discard). An empty widget renders nothing unless `canAdd` and an add is in progress. Category headings come from `ConfigService` labels (the page passes `title`). A page with no entries in any category shows an "Eintrag hinzufügen" button that lets the user pick the category: `ui-info-add` (small component: `te-btn--secondary` opening a list of the categories, emitting the chosen `InfoType`).
5. **`ui-image-picker`** — opened in the panel through `PopoverService.showPopover(title, UiImagePickerComponent, props)` (props: `entityType`, `entityId`, `role: 'portrait' | 'banner' | 'cover'`, `currentId?`), so it is a PopoverChild (`props` input, `dismissPopover` output). Lists images through `GalleryService.search`: tagged with the entity first (`displayFirst`), then all others of the kind that fits the role (portrait → `portrait`, banner/cover → `location`, `scene`, `banner`), paged by "Mehr laden". Tiles 3:4 in three columns for portraits, 4:3 in two otherwise; the current one ringed (`aria-current="true"`). Picking calls `ImageService.setDisplayImage(entityType, entityId, role, imageId)` (which also tags it) and closes. "Neues Bild hochladen" at the top opens the existing upload form pre-tagged with the entity and the role's kind.
6. **`ui-energy-bar`** — inputs `attribute: Attribute`, `label: string`, `canChange = false` (− / + and quick entry), `canEdit = false` (edit mode via the strip's pencil, handled by the parent strip); outputs `valueChange: number` (the new current value), `maxChange: number`, `remove: void`. Fill colour from `--energy-<type>` (lep, aup, asp, kap, erp; fallback `--ink-muted`). Above max: full bar with `energy-over` from the right as wide as the excess (capped at 100 %); below zero: `energy-under` from the left as wide as the deficit; both at 75 % opacity. − / + change by one. Tapping the number opens quick entry: an input that accepts "−7" / "+3" (relative) or "12" (absolute), shows the result ("→ 18 / 32"), Speichern / Abbrechen, Enter and Escape. **`ui-energy-strip`** (small): a row (`layout: 'row'`, person page) or stack (`'stack'`, panel) of bars, a pencil (when `canEdit`) that switches every bar to an edit row (current, max, ×) plus "+ Energie hinzufügen" listing the bar attributes from `RulesService` the character does not have; outputs `change: { type; current?; max? }`, `remove: type`, `add: type`.
7. **`/dev/ui`**: a sample each, with stubbed services where they save.

## Constraints

- PR into `redesign`. Before it: `npx tsc --noEmit -p tsconfig.app.json`, `ng test --watch=false --browsers=ChromeHeadless`, `ng build`, `ng build --configuration=production`, and the database tests (`docker run --rm -v "D:/Repository/The-Eighth:/repo:ro" postgres:16 bash /repo/supabase/tests/run.sh`).
- Migration 038 is additive; on an existing database it is applied alone with `psql -1 -v ON_ERROR_STOP=1` (note in CLAUDE.md and `docker-compose.portainer.yml`).
- No private data in commits or PR texts.

## Left to the builder

- Exact layout of the quick-entry popover (inline under the bar on phones).
- How "Mehr laden" pages in the picker (page size 24).
- Focus handling when an entry switches to the editor (focus the editor) and back (focus the entry).
