# Redesign 3b: Editing Components Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The building blocks that change data — bulk access (with a new database function), info entries edited in place, the image picker, energies — tested and shown on `/dev/ui`.

**Architecture:** Migration 038 adds `change_entities_access()`, which applies each item's new list through `set_entity_access()` in one transaction. `AccessStateService` gains `watchMany` / `changeMany`. New standalone components in `src/app/shared/ui/` as in 3a; InfoWidget, ImagePicker and AccessPopover save through existing services, EnergyBar/Strip report changes to the page.

**Tech Stack:** Angular 22, PostgreSQL 16 (Supabase), Jasmine/Karma, SQL tests in `supabase/tests/`.

**Spec:** `docs/superpowers/specs/2026-12-21-redesign-editing-components-design.md`

## Global Constraints

- Branch `redesign-3b-editing`; PR into `redesign`.
- **No private data in commits, PR texts or files** (no session links, emails, user IDs); if it seems needed, ask the user one standalone question first.
- 3a conventions: `src/app/shared/ui/<name>/`, standalone, OnPush, `input()`/`output()`, `Ui<Name>Component`, selector `ui-<name>`, exported by SharedModule, a spec each, colours only from tokens / `tint()`, German copy, icons via `<app-icon>`, icon-only buttons with `aria-label`.
- A string in a shell command never contains backticks or `$` meant for the target file: write such files with the editor.
- Before the PR: `npx tsc --noEmit -p tsconfig.app.json`, `ng test --watch=false --browsers=ChromeHeadless`, `ng build`, `ng build --configuration=production`, `docker run --rm -v "D:/Repository/The-Eighth:/repo:ro" postgres:16 bash /repo/supabase/tests/run.sh`.

## Review Focus

- **Bulk access with a refused item** (a player selecting their own and someone else's image): nothing changes on any — SQL test in Task 1.
- **A user in grant and revoke at once**: ends revoked — SQL test in Task 1.
- **InfoWidget while one entry is being edited**: another tap does not discard the text — spec in Task 3.
- **Energy quick entry with bad input** ("abc", "--3", empty): no change, Speichern disabled — spec in Task 5.
- **AccessPopover dash rows untouched**: Übernehmen does not change users whose row the user did not click — spec in Task 2.

---

### Task 1: Migration 038 `change_entities_access`

**Files:** Create `supabase/migrations/038_change_entities_access.sql`, `supabase/tests/038_change_entities_access.test.sql`; modify `CLAUDE.md` (migration list; "Migration 038 on an existing database": apply alone with `psql -1 -v ON_ERROR_STOP=1`), `docker-compose.portainer.yml` (same note where 037's is), `src/types/supabase.ts` only if it lists functions (else leave; the app casts).

**Interfaces:** `change_entities_access(p_entity_type TEXT, p_entity_ids UUID[], p_grant UUID[], p_revoke UUID[]) RETURNS TEXT[]` — see spec item 1.

- [ ] **Failing test** (`038_…test.sql`, style of `037_…test.sql`, fixtures gm/p1/p2/claude): as GM, two images; `change_entities_access('image', [i1,i2], [p1], '{}')` → both have a row for p1; returns `{image}`. Then grant p2 + revoke p1 → p1 gone from both, p2 on both. p1 in grant and revoke → revoked. As p1 with `[own image, gm image]` and grant p2 → `test.denied`, and the own image has no row for p2 afterwards. Person with a portrait: `change_entities_access('person', [person], [p2], '{}')` → the portrait image gets p2 too; returns contains `image`. Empty id list → `{}`-ish no-op. Anon: denied.
- [ ] Run `docker run --rm -v "D:/Repository/The-Eighth:/repo:ro" postgres:16 bash /repo/supabase/tests/run.sh` → FAIL (function missing).
- [ ] Implement (plpgsql, SECURITY INVOKER, loop over `DISTINCT unnest(p_entity_ids)`, new list `ARRAY(SELECT user_id FROM document_access WHERE … UNION SELECT unnest(p_grant) EXCEPT SELECT unnest(p_revoke))`, `PERFORM`/collect `set_entity_access(...)`, return distinct union); `REVOKE … FROM PUBLIC, anon; GRANT EXECUTE … TO authenticated`; `COMMENT ON FUNCTION`.
- [ ] Run → PASS (all suites). Docs. Commit "Add change_entities_access() for access on several items at once".

### Task 2: `watchMany` / `changeMany` and `ui-access-popover`

**Files:** Modify `src/app/shared/services/access-state.service.ts` (+ spec); create `src/app/shared/ui/access-popover/…`.

**Interfaces:** `watchMany(entityType: string, ids: string[]): Observable<MemberAccess[]>`, `MemberAccess = { user: User; seen: number; total: number }` (non-GM, non-assistant users, by name; `seen` = items with a row for the user or owned by them; one `document_access` query `entity_type = type AND entity_id IN ids`, plus the items' owners from the caller — input `owners: Record<id, ownerId>`; refetch on the shared watch and on a closed form as `watch`). `changeMany(entityType, ids, grant: string[], revoke: string[]): Promise<boolean>` (RPC, `broadcastAccessChange` per returned type, false on error). Component inputs `entityType`, `ids`, `owners: Record<string, string>`; output `closed: boolean`.

- [ ] Failing specs (service): counts per user from rows and owners; GM and assistant left out; `changeMany` calls `rpc('change_entities_access', { p_entity_type, p_entity_ids, p_grant, p_revoke })` and broadcasts each returned type.
- [ ] Failing specs (component): row states ticked / mixed (`indeterminate`, `aria-checked="mixed"`, "1 von 3") / empty; GM row ticked + disabled; a click on a mixed row makes it ticked, again empty; "Allen geben" / "Niemandem"; Übernehmen sends only clicked rows (grant = rows set to all and not all before, revoke = rows set to none and not none before), then `closed(true)`; Abbrechen and Escape `closed(false)` without a call; untouched mixed rows are in neither list.
- [ ] Implement per bundle.css "Access popover" (as panel content: no fixed width, fills the panel). Commit.

### Task 3: `ui-info-widget` and `ui-info-add`

**Files:** Create `src/app/shared/ui/info-widget/…`, `src/app/shared/ui/info-add/…`.

**Interfaces:** spec item 4. Saving: `DataService.storeInfo(info, collection, parentId, id?)` with `info = { content, type, owner? }` exactly as `EditInfoComponent.save()` builds it (read it first and mirror it, incl. owner handling).

- [ ] Failing specs: entries render as `app-markdown` with `ui-access`; tap (when `canEdit`) shows `app-rich-text-editor` with the entry's text and Abbrechen / Speichern; Speichern calls `storeInfo` with the new content and leaves edit mode; Abbrechen restores; while editing one entry a tap on another does nothing; + (when `canAdd`) adds an empty editor at the end and saves a new info of the widget's `type`; empty `infos` and no add in progress renders nothing; `ui-info-add` lists the categories it is given and emits the chosen type.
- [ ] Implement per bundle.css "Info widget". Commit.

### Task 4: `ui-image-picker`

**Files:** Create `src/app/shared/ui/image-picker/…`.

**Interfaces:** PopoverChild: `@Input() props: { entityType: ImageEntityType; entityId: string; role: 'portrait' | 'banner' | 'cover'; currentId?: string }` (signal input not possible for the bridge's `props` assignment: use a plain `@Input` or a setter feeding a signal), `@Output() dismissPopover`. Kinds per role: portrait → `['portrait']`, banner/cover → `['location', 'scene', 'banner']` (check `ImageKind` values in `core/models/image.ts` and use those that exist).

- [ ] Failing specs: first search with the entity tag and `displayFirst`, second for all images of the kinds without the tag (duplicates removed); portrait uses the 3-column 3:4 class; the current image has `aria-current="true"`; picking calls `ImageService.setDisplayImage(type, id, role, imageId)` then emits `dismissPopover`; "Mehr laden" fetches the next page (24); "Neues Bild hochladen" opens the upload form via `PopoverService`? — no (one popover at a time): emit an `upload` intent handled by switching the panel: implement as `EntityImagesService.add(type, id)` only after closing the picker (`dismissPopover` first, then `add`).
- [ ] Implement per bundle.css "Image picker". Commit.

### Task 5: `ui-energy-bar` and `ui-energy-strip`

**Files:** Create `src/app/shared/ui/energy-bar/…`, `src/app/shared/ui/energy-strip/…`; pure parsing in `src/app/shared/ui/energy-bar/quick-entry.ts` (+ spec).

**Interfaces:** `parseQuickEntry(text: string, current: number): number | null` ("−7"/"-7" → current − 7, "+3" → current + 3, "12" → 12, anything else → null; Unicode minus accepted). Bar and strip per spec item 6.

- [ ] Failing specs (parser): the three forms, Unicode minus, spaces, "abc", "--3", "", "+" → null.
- [ ] Failing specs (bar): fill width = current/max (clamped 0–100 %), colour class per type; over-max overlay width = excess/max capped at 100 %; below-zero overlay = |current|/max capped; − / + emit current∓1 only when `canChange`; tapping the value opens quick entry with result preview "→ 18 / 32"; Enter saves (emits `valueChange`), Escape cancels; bad input disables Speichern.
- [ ] Failing specs (strip): renders a bar per attribute in rules order; pencil (when `canEdit`) shows edit rows (current, max, ×) and "+ Energie hinzufügen" with the bar attributes from `RulesService` not present; emits `change`, `remove`, `add`.
- [ ] Implement per bundle.css "Energy bar". Commit.

### Task 6: `/dev/ui`, docs, checks

- [ ] `/dev/ui` sections with stubbed services (access-popover with three users and mixed state, info widgets of two categories, image picker in a framed box, energy strip in row and stack with over/under examples); preview specs for each.
- [ ] CLAUDE.md: Redesign components line gains the 3b components and `watchMany`/`changeMany`; migration 038 in the list. UX guide building blocks line.
- [ ] All checks from Global Constraints; browser check of `/dev/ui` at 1440 / 390 px; check commits and the PR text for private data; push; PR link `compare/redesign...redesign-3b-editing`.
