# Combat Map Picker Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let the GM pick an existing combat map for the running fight, found by the fight's optional place, upload new maps tagged with that place, and reset the token positions.

**Architecture:** One migration adds `combat_sessions.place_id`. `CombatMapService` gains the session-place, pick, reset and duplicate-aware upload calls. A new `CombatMapPickerComponent` (popover, CombatModule) searches maps through `GalleryService.search()` in two groups (place's maps incl. sub-places, then all others). The map toolbar swaps its upload label for "Karte wählen" and gains "Aufstellung zurücksetzen".

**Tech Stack:** Angular 22 (Eager change detection, NgModules), Supabase/PostgREST, Postgres RLS, Jasmine/Karma, psql DB tests.

**Spec:** `docs/superpowers/specs/2026-12-17-combat-map-picker-design.md`

## Global Constraints

- The place is optional: no place → the picker lists all combat maps.
- "A place's maps" = images of kind `combat_map` tagged with the place or a sub-place, any role (`search_images` with `p_tags` place and children `true`).
- Grid comes from the map image's `image_map_settings`; picking an image without one creates the default row.
- Changing the map keeps token positions (map pixels).
- Only GMs see the picker, reset and place controls; RLS (`combat_sessions_update_policy`, `is_gm()`) already enforces writes.
- No browser dialogs for the new reset confirmation (inline confirm).
- UI copy: "Karte wählen", "Neue Karte hochladen", "Aufstellung zurücksetzen", "Ort", "Karten dieses Orts", "Alle Karten", "Keine Karten gefunden."
- Buttons use the common styles (`.btn`, `.btn-icon`, `.btn-text`, `.btn-image` with `.active`); component SCSS only arranges.
- Work on a new branch `feature/combat-map-picker` from `development`. Commit only when the user asks.
- A stored duplicate of another kind (e.g. the same file as a scene) is not reused: the upload creates a `combat_map` image, so the picker finds it later.

## Review Focus

1. Re-uploading a map file that is already stored: expect the existing image to be picked (and tagged with the place), not a second copy — "a map used in several fights is stored once". Test in Task 2.
2. A map present in both groups (tagged with the place): it must show once, in the place group. Test in Task 3.
3. Tagging the uploaded map with the place fails (e.g. place deleted meanwhile): the map is still set for the fight and the picker shows a message instead of reporting the whole upload failed. Test in Task 2.
4. Reset with no placed tokens or no running session: no error, nothing deleted. Test in Task 2.
5. The fight's place was deleted or is hidden from the GM's view list: `place_id` null after delete (FK `SET NULL`); the picker starts without a place. DB test in Task 1.

---

### Task 1: `combat_sessions.place_id` (migration 036)

**Files:**
- Create: `supabase/migrations/036_combat_session_place.sql`
- Create: `supabase/tests/036_combat_session_place.test.sql`
- Modify: `src/types/supabase.ts` (regenerated)
- Modify: `CLAUDE.md` (migration list: `036` …)

**Interfaces:**
- Produces: column `combat_sessions.place_id UUID NULL REFERENCES places(id) ON DELETE SET NULL`, with `COMMENT ON COLUMN` ("The place the fight happens in, if any; the map picker lists its maps first.") and an index on it.

- [ ] **Step 1: Write the DB test** (ids `e3600000-…`, GM `…0a`, player `…0b`, same header style as `035_image_gallery.test.sql`):
  - GM creates a place and a session; `UPDATE combat_sessions SET place_id = :place` → `test.eq(place_id, :place, 'a GM sets the fight''s place')`.
  - As p1: `test.eq(test.affected($$UPDATE combat_sessions SET place_id = NULL WHERE id = …$$), 0, 'a player cannot change the fight''s place')` (RLS hides rows from UPDATE; use whichever helper fits, `test.denied` if it raises).
  - As GM: `DELETE FROM places WHERE id = :place` → `test.eq(place_id IS NULL, true, 'deleting the place clears it on the fight')`.
- [ ] **Step 2: Run it and see it fail**: `MSYS_NO_PATHCONV=1 docker run --rm -v "D:/Repository/The-Eighth:/repo:ro" postgres:16 bash /repo/supabase/tests/run.sh 036` → fails on the missing column.
- [ ] **Step 3: Write the migration.**
- [ ] **Step 4: Run the DB tests** (all files) → every check passes.
- [ ] **Step 5: Apply locally and regenerate types**: `docker exec -i supabase_db_The-Eighth psql -U postgres -v ON_ERROR_STOP=1 -q < supabase/migrations/036_combat_session_place.sql`, then `npx supabase gen types typescript --local > src/types/supabase.ts`; `npx tsc --noEmit -p tsconfig.app.json` passes.
- [ ] **Step 6: CLAUDE.md** migration list: "`036` `combat_sessions.place_id`, the fight's optional place for the map picker".

### Task 2: `CombatMapService`: place, pick, reset, duplicate-aware upload

**Files:**
- Modify: `src/app/combat/services/combat-map.service.ts`
- Test: `src/app/combat/services/combat-map.service.spec.ts`

**Interfaces:**
- Consumes: `CombatService.ensureActiveSession(): Promise<string | null>`, `ImageService.findDuplicate(file)`, `ImageService.upload(file, 'combat_map', { keepSize: true })`, `ImageService.link(imageId, 'place', placeId, 'map')`.
- Produces:
  - `CombatMap.imageId: string | null` (from `map_image.id`).
  - `getPlaceId(): Promise<string | null>`: the running session's `place_id` (null without a session).
  - `setPlace(placeId: string | null): Promise<boolean>`: updates the running session.
  - `useImage(imageId: string): Promise<boolean>`: `ensureMap()`, `image_map_settings` upsert `{ image_id }` with `ignoreDuplicates`, then `combat_maps.image_id`.
  - `uploadImage(file: File, placeId?: string | null): Promise<UploadResult>` with `type UploadResult = 'ok' | 'untagged' | 'failed'`. Duplicate (`findDuplicate` returns a `combat_map` image) → `useImage` that one; otherwise today's upload path. With a place, then `link(..., 'map')`; a link error (except duplicate key) → `'untagged'`.
  - `resetTokens(): Promise<boolean>`: ids of the running session's combatants, then `combat_tokens` delete `in('combatant_id', ids)`; no session or no combatants → `true` without a delete.

- [ ] **Step 1: Write the failing specs** (extend the existing mock setup):
  - `'reads the map image id'`: `transform` of a row with `map_image.id: 'img1'` → `imageId === 'img1'`; without image → `null`.
  - `'reads and sets the running fight\'s place'`: `setPlace('pl1')` updates `combat_sessions` with `{ place_id: 'pl1' }` `.eq('id', <session>)`; `setPlace(null)` writes `null`.
  - `'picking a map points the fight at it and gives it a default grid if it has none'`: `useImage('img2')` upserts `image_map_settings` `{ image_id: 'img2' }` with `{ onConflict: 'image_id', ignoreDuplicates: true }` and updates `combat_maps` `image_id: 'img2'`.
  - `'uploading a file that is already stored picks the stored map instead of a copy'`: `findDuplicate` → `{ id: 'old', kind: 'combat_map' }` → `upload` not called, `combat_maps.image_id === 'old'`, result `'ok'`.
  - `'an upload with a place tags the map as a map of that place'`: `link` called with `(newId, 'place', 'pl1', 'map')`.
  - `'a failed place tag keeps the map and reports it untagged'`: `link` rejects → result `'untagged'`, the map row still updated, image not deleted.
  - `'reset deletes the tokens of the running fight\'s combatants'` and `'reset does nothing without combatants'` (no delete call, returns `true`).
  - Update existing upload specs to the `UploadResult` return.
- [ ] **Step 2: Run** `ng test --watch=false --browsers=ChromeHeadless --include='**/combat-map.service.spec.ts'` → the new specs fail.
- [ ] **Step 3: Implement** the interfaces above; add `place_id` nowhere in the map watch (the picker reads it on open).
- [ ] **Step 4: Run** the spec → passes.

### Task 3: `CombatMapPickerComponent`

**Files:**
- Create: `src/app/combat/components/combat-map-picker/combat-map-picker.component.{ts,html,scss,spec.ts}`
- Modify: `src/app/combat/combat.module.ts` (declare it)
- Modify: `src/app/shared/components/tag-picker/tag-picker.component.ts` (+ spec): `@Input() types: ImageEntityType[] | null = null` limits suggestions to those types.

**Interfaces:**
- Consumes: Task 2's `getPlaceId`, `setPlace`, `useImage`, `uploadImage`, `getMap()` (for `imageId`); `GalleryService.search(filter, offset, limit)`; `TagTargetService.getTargetMap()` for the place's name; `DEFAULT_FILTER`.
- Produces: `CombatMapPickerComponent` with `@Input() props: { currentImageId: string | null }`, `@Output() dismissPopover = new EventEmitter<boolean>()`; opened with `popover.showPopover('Karte wählen', CombatMapPickerComponent, { currentImageId })`.

Behaviour:
- On init: `placeId = await getPlaceId()`, then load.
- Load: with a place, `placeMaps = search({ ...DEFAULT_FILTER, kinds: ['combat_map'], tags: [{ type: 'place', id }], children: true }, 0, 200)`; `otherMaps` = pages of 60 from `search({ ...DEFAULT_FILTER, kinds: ['combat_map'] }, offset)` with ids of `placeMaps` removed; more pages through `<app-loading-trigger>`. Without a place, only `otherMaps` (heading "Alle Karten" is then omitted or kept; builder's call).
- Place field: chip with the place's name and a `.btn-icon small` remove button, or `<app-tag-picker [types]="['place']" label="Ort">`. Picking/removing calls `setPlace()` then reloads.
- Thumbnails `.btn-image`, `.active` on `currentImageId`; click → `useImage(id)`, then `dismissPopover.emit(true)`; failure → inline `.error` message.
- "Neue Karte hochladen": `<label class="btn">` with a file input (`MAP_IMAGE_TYPES`); `uploadImage(file, placeId)`; `'ok'` closes; `'untagged'` stays open with "Die Karte ist gesetzt, konnte aber nicht dem Ort zugeordnet werden."; `'failed'` shows "Die Karte konnte nicht hochgeladen werden."
- A generation counter drops results of a superseded load (place changed while loading), as in `ImageStripComponent`.

- [ ] **Step 1: Write the failing specs**:
  - tag-picker: `'suggests only the given types'`.
  - `'starts on the fight\'s place and lists its maps first, then the other maps'`: `getPlaceId` → `'pl1'`; search calls: first with `tags [{type:'place',id:'pl1'}]`, `children: true`, `kinds ['combat_map']`; second with no tags; rendered order place group then others.
  - `'shows a map tagged with the place only once'`: both searches return `m1` → one `m1` tile, in the place group.
  - `'without a place lists all combat maps'`: a single search without tags.
  - `'choosing a place stores it on the fight and reloads'` / `'removing the place clears it'`.
  - `'marks the current map'`: tile of `currentImageId` has `.active`.
  - `'picking a map uses it and closes'`: `useImage('m2')`, `dismissPopover` emitted.
  - `'uploads a new map for the chosen place'`: `uploadImage(file, 'pl1')`; result `'untagged'` keeps it open with the message.
  - `'drops the result of a load the place change superseded'`.
- [ ] **Step 2: Run** the two spec files → fail.
- [ ] **Step 3: Implement** component, template, SCSS (grid like the gallery's thumbnails, arrangement only), module declaration, tag-picker input.
- [ ] **Step 4: Run** → pass.

### Task 4: Map toolbar: "Karte wählen" and "Aufstellung zurücksetzen"

**Files:**
- Modify: `src/app/combat/components/combat-map/combat-map.component.{ts,html}` (+ spec)
- Modify: `CLAUDE.md` (*Combat Map* section; test count)

**Interfaces:**
- Consumes: Task 2 `resetTokens()`, `CombatMap.imageId`; Task 3 picker.
- Produces: `chooseMap()`, `resetTokens()`, `confirmingReset: boolean` on `CombatMapComponent`.

- [ ] **Step 1: Write the failing specs**:
  - `'opens the map picker with the current map'`: `chooseMap()` → `popover.showPopover('Karte wählen', CombatMapPickerComponent, { currentImageId: 'img1' })`.
  - `'resets the tokens only after confirming inline'`: first click sets `confirmingReset`, `resetTokens` not called; confirm → called once; cancel → flag cleared, not called.
  - `'players see neither the picker nor the reset'`: no `Karte wählen` / `Aufstellung zurücksetzen` text for a non-GM.
  - Remove/replace the specs of the old upload label in this component.
- [ ] **Step 2: Run** → fail.
- [ ] **Step 3: Implement**: the GM group shows `.btn` "Karte wählen", "Bild entfernen" (when a map image is set, unchanged), and `.btn` "Aufstellung zurücksetzen" which turns into "Wirklich zurücksetzen?" with "Ja" / "Abbrechen" (`.btn`) while `confirmingReset`; errors through the existing `whileBusy(…, 'Die Aufstellung konnte nicht zurückgesetzt werden.')`. Drop the toolbar's own upload input and `upload()`.
- [ ] **Step 4: Run** the whole suite: `ng test --watch=false --browsers=ChromeHeadless` → all pass; `npx tsc --noEmit -p tsconfig.app.json`; `ng build --configuration=production` passes.
- [ ] **Step 5: CLAUDE.md**: under *Combat Map*, the picker (place's maps incl. sub-places first, then all combat maps; `combat_sessions.place_id` set from the picker; uploads tagged `map` with the place; a re-uploaded file picks the stored map) and the reset; update "N passing as of 2026-12-17".
- [ ] **Step 6: Browser check** with the headless probe (`scratchpad/rt/shot2.cjs`, `MSYS_NO_PATHCONV=1`, GM): open `/combat`, map mode, "Karte wählen", choose a place with a tagged map, pick it, reset the tokens; screenshot each step. Revert any test data afterwards.
