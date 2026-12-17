# Unified Image Model (#99) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every uploaded image becomes one `images` row, tagged with entities through `image_links`, shared through `document_access`; all existing images migrated and every view showing the same images as before.

**Architecture:** Migration 034 adds `images`, `image_links`, `image_map_settings`, the `entity_display_images` view, `set_entity_access()` and a re-runnable `migrate_legacy_images()` that 034 calls once. The app reads display images through one `DisplayImageService` (one query per list, joined in the service) and writes through `ImageService`. Old columns and the `scenes` tables stay unread until a later drop migration.

**Tech Stack:** PostgreSQL (Supabase, RLS), Angular 22, RxJS, Jasmine/Karma, Node MCP server (zod), tsx scripts.

**Spec:** `docs/superpowers/specs/2026-12-14-unified-image-model-design.md`

## Global Constraints

- New migration file `supabase/migrations/034_images.sql`; never edit 001–033.
- Every new table: RLS on, assistant read policy that calls `is_assistant()` **directly**, `COMMENT ON TABLE` + on `kind` / `role`, member of `supabase_realtime`, `REPLICA IDENTITY FULL` on `image_links`.
- No access filters in client queries; RLS scopes everything.
- `kind` enum `image_kind`: `scene`, `portrait`, `banner`, `location`, `combat_map`, `icon`, `other`.
- `entity_type` enum `image_entity_type`: `person`, `place`, `quest`, `note`, `enemy`, `achievement`, `historic_event`.
- `role` enum `image_role`: `depicts` (default), `portrait`, `banner`, `cover`, `icon`, `map`. One `portrait`/`banner`/`cover`/`icon` per entity.
- No link grants access. Images are visible to owner, GM, assistant, `document_access(entity_type='image')`, or — only — when referenced by `combat_maps.image_id` (every `authenticated` user).
- Storage paths for new uploads: `images/<image id>/<name>-<nanoid>.<ext>`; storage policies use `objects.name`.
- Raster only (`image/png`, `image/jpeg`, `image/gif`, `image/webp`), as `MAP_IMAGE_TYPES` today.
- Buttons/inputs use the common styles (`.btn`, `.btn-icon`, `.form-group`); UI copy in German like the surrounding UI.
- LF line endings. Commits end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- DB tests: `docker run --rm -v "D:/Repository/The-Eighth:/repo:ro" postgres:16 bash /repo/supabase/tests/run.sh 034`.
- Apply to local DB from the Bash tool: `docker exec -i supabase_db_The-Eighth psql -U postgres -v ON_ERROR_STOP=1 -q < supabase/migrations/034_images.sql` (take a `pg_dump -Fc -n public -n storage` first).

## Review Focus

1. **A person shared with a player after migration whose portrait was not carried over** — the player sees the placeholder, never an error; the person list still renders. (Task 6 test `renders a person whose portrait is not visible`.)
2. **Legacy columns holding `''`, NULL, or a path that two columns share** — skipped / one image with two links, never a duplicate image or a failed migration. (Task 2 test block "edge rows".)
3. **Upload fails halfway (row inserted, file upload throws)** — no orphan `images` row and no orphan link remain. (Task 4 test `rolls back the row when the upload fails`.)
4. **A player tries to link someone else's unshared image as their PC's portrait by id** — denied. (Task 1 test `cannot link an image they cannot read`.)
5. **Revoking a player's access to a person also hides the carried-over portrait, and the player's open page updates** — `set_entity_access` removes both and the component broadcasts both entity types. (Task 3 tests.)

---

### Task 1: Schema, RLS and storage policies (migration 034, part 1)

**Files:**
- Create: `supabase/migrations/034_images.sql`
- Create: `supabase/tests/034_images.test.sql`
- Modify: `src/types/supabase.ts` (regenerate after applying locally)

**Interfaces:**
- Produces (SQL): tables `images`, `image_links`, `image_map_settings`; `combat_maps.image_id UUID REFERENCES images(id) ON DELETE SET NULL`; `entity_visible(p_type image_entity_type, p_id UUID) RETURNS BOOLEAN` (SECURITY INVOKER, STABLE); view `entity_display_images (entity_type, entity_id, role, image_id, storage_path, width, height)` with `security_invoker = true`, roles `portrait|banner|cover|icon` only; `is_entity_owner()` gains `WHEN 'image'`.

- [ ] **Step 1: Write the failing test** `supabase/tests/034_images.test.sql`, in the style of `014_combat_map.test.sql` (`test.login`, `test.eq`, `test.denied`, `test.affected`, everything in `BEGIN … ROLLBACK`). Fixture: GM creates person `katun` (owner p1), person `villain` (GM, unshared), place `docks` shared with p1, image `scene1` (GM), image `p1img` (p1). Assertions, one each:
  - p1 sees `p1img`, not `scene1`; after GM inserts `document_access('image', scene1, p1)` p1 sees `scene1`; p2 still doesn't.
  - GM sets `scene1` as `portrait` of `docks`-shared person: p2 (no access row) cannot see the image — `test.eq((SELECT count(*) FROM images WHERE id = scene1), 0::BIGINT, 'portrait link grants nothing')`.
  - `depicts` link `scene1 → villain`: p1 (who sees scene1) sees 0 rows in `image_links` for it; GM sees 1.
  - Enemy link visible to GM, 0 rows for p1.
  - second `portrait` for the same person → `unique_violation`; second `depicts` is fine.
  - link to a non-existent entity id → exception (`foreign_key_violation` raised by the trigger).
  - p1 sets `p1img` as portrait of `katun` (owns both): ok. p1 sets `p1img` as portrait of `villain`: denied. p1 links `scene1` before it was shared (`cannot link an image they cannot read`): denied.
  - `DELETE FROM people WHERE id = katun` (as p1): `image_links` for katun 0, `images` row `p1img` still 1.
  - image used in `combat_maps.image_id`: p2 sees the image and its `image_map_settings` row; p2 cannot update `image_map_settings` (`test.affected` = 0).
  - storage: p1 may insert `images/<p1img>/a.png`, not `images/<scene1>/a.png`; GM may.
  - assistant reads `images` and `image_links`, `test.affected` on insert into `images` = denied.
  - `entity_display_images` as p1 returns `katun`'s portrait and nothing for `villain`.

- [ ] **Step 2: Run to verify it fails**
Run: `docker run --rm -v "D:/Repository/The-Eighth:/repo:ro" postgres:16 bash /repo/supabase/tests/run.sh 034`
Expected: FAIL — `relation "images" does not exist`.

- [ ] **Step 3: Write the schema part of `034_images.sql`**
  - Tables/columns as in the spec's schema section (`in_game_day BIGINT`, `in_game_precision` same enum as `historic_events`; `width/height` `CHECK (> 0)`; `sha256 TEXT` with plain index; `owner_id DEFAULT auth.uid()`). `image_map_settings` defaults/checks copied from `combat_maps` (014). `image_links`: `UNIQUE (image_id, entity_type, entity_id, role)`, partial unique index `ON (entity_type, entity_id, role) WHERE role IN ('portrait','banner','cover','icon')`, index `(entity_type, entity_id)`, `sort_order INTEGER NOT NULL DEFAULT 0`.
  - `images` policies: SELECT = `owner_id = auth.uid() OR is_gm() OR is_assistant() OR EXISTS(document_access …'image'…) OR EXISTS (SELECT 1 FROM combat_maps WHERE image_id = images.id)` — the last clause `TO authenticated` via a separate permissive policy. The assistant read policy is its own PERMISSIVE policy calling `is_assistant()` directly. INSERT any authenticated (`owner_id = auth.uid()`); UPDATE/DELETE owner or GM.
  - `image_links` policies: SELECT = image readable (`EXISTS (SELECT 1 FROM images WHERE id = image_id)`) AND `entity_visible(entity_type, entity_id)`. INSERT/UPDATE/DELETE: image readable AND `entity_visible` AND (role = `depicts` → image owner or GM; other roles → `may_update_entity(entity_type, entity_id)`). Add helper `may_update_entity(p_type, p_id) RETURNS BOOLEAN` (SECURITY DEFINER, `search_path` pinned): owner-or-GM for person/place/quest/note/achievement, `is_gm()` for enemy/historic_event.
  - Existence trigger `image_links_entity_exists` (BEFORE INSERT OR UPDATE, SECURITY DEFINER): `RAISE … USING ERRCODE = 'foreign_key_violation'` if the row is missing in the entity's table. AFTER DELETE trigger `remove_image_links()` on `people`, `places`, `quests`, `notes`, `enemies`, `achievements`, `historic_events`, passing the type as `TG_ARGV[0]`.
  - `image_map_settings`: SELECT when the image is readable; INSERT/UPDATE/DELETE `is_gm()`; assistant read.
  - `combat_maps.image_id`; `is_entity_owner()` re-created with `WHEN 'image'` (repeat the pinned `search_path`, as 010 does).
  - `images.caption` as mention source: `CREATE TRIGGER images_mentions … rebuild_mentions('image', 'caption')` — and add `image` to whatever enum/check `mentions.source_type` uses (see 012/019 for how `enemy` was added).
  - Storage policies on `storage.objects` for `split_part(objects.name,'/',1) = 'images'`: INSERT/UPDATE/DELETE when `EXISTS (SELECT 1 FROM images i WHERE i.id::text = split_part(objects.name,'/',2) AND (i.owner_id = auth.uid() OR is_gm()))`, bucket from 026's tenant-bucket pattern.
  - `ALTER PUBLICATION supabase_realtime ADD TABLE images, image_links, image_map_settings;` `REPLICA IDENTITY FULL` on `image_links`.
  - Assistant: COMMENTs on the three tables, `images.kind`, `image_links.role`, `image_links.entity_type`.

- [ ] **Step 4: Run to verify it passes**
Run: the Step 2 command, then the full suite without filter.
Expected: every `034` line `ok`, no `FAIL` anywhere (incl. 015/016 assistant schema tests, which may need the new tables added to their expected lists).

- [ ] **Step 5: Apply locally and regenerate types**
Bash: dump, then apply 034 as in Global Constraints. Regenerate `src/types/supabase.ts` with `npx supabase gen types typescript --local > src/types/supabase.ts`; `npx tsc --noEmit -p tsconfig.app.json` passes.

- [ ] **Step 6: Commit** — `Add images, image links and map settings with RLS (#99)`

---

### Task 2: Data migration (migration 034, part 2)

**Files:**
- Modify: `supabase/migrations/034_images.sql` (append)
- Modify: `supabase/tests/034_images.test.sql` (append a block)

**Interfaces:**
- Produces: `migrate_legacy_images() RETURNS VOID` (SECURITY DEFINER, idempotent: skips sources already migrated, matched by `storage_path` / scene id); 034 ends with `SELECT migrate_legacy_images();`.

- [ ] **Step 1: Write the failing test block** "legacy migration": as superuser insert legacy rows — scene `s1` (owner p1) with `scene_people` katun + villain and `document_access('scene', s1, p2)`; `people.image='people/k/a.png'`, `people.banner='banners/k/b.png'` on katun (shared with p2 via `document_access('person',katun,p2)`); `places.image` on docks; `achievements.icon`; `enemies.image`; a `combat_maps` row with image 2000×1400 and `grid_size 50`. Edge rows: a person with `image = ''`, a person with `image = NULL`, a place whose `image` equals katun's `people.image` path. Then `SELECT migrate_legacy_images();` twice. Assert:
  - `images` id `s1` exists, kind `scene`, owner p1, caption kept; 2 `depicts` links; `document_access` row is `('image', s1, p2)`, no `'scene'` rows left.
  - katun: one `portrait` (kind `portrait`) and one `banner` link; each image has a `document_access('image', …, p2)` row.
  - shared path: one `images` row, two links (person `portrait` + place `cover`).
  - `''`/NULL produce nothing. Running twice changes no counts.
  - enemy image: kind `portrait`, link `cover`, no access rows. Combat map: kind `combat_map`, width 2000, `image_map_settings.grid_size = 50`, `combat_maps.image_id` set, no access rows; owner = GM when the session has no owner.

- [ ] **Step 2: Run to verify it fails** — `run.sh 034`; expected FAIL `function migrate_legacy_images() does not exist`.

- [ ] **Step 3: Implement `migrate_legacy_images()`** per the spec's migration table: one image per distinct path (priority for `kind` if a path appears twice: scene > portrait > banner > location > icon > combat_map); owner = source entity's owner, combat map = session owner else any GM (`SELECT user_id FROM user_roles WHERE role='gm' LIMIT 1`); copy entity `document_access` rows onto portrait/banner/cover/icon images (not enemy, not combat map); rename scene access rows. End with count checks that `RAISE EXCEPTION` when the number of distinct non-empty legacy paths ≠ migrated images for them, or legacy references ≠ links.

- [ ] **Step 4: Run to verify it passes** — `run.sh 034`, then full suite; no `FAIL`.

- [ ] **Step 5: Apply locally**: the schema part is already applied (Task 1), so pipe only the appended section (function + call, copied to a scratch file) through the same `docker exec … psql` command. Compare counts against the old columns with one query; note the numbers in the commit message.

- [ ] **Step 6: Commit** — `Migrate existing images and scenes onto the image model (#99)`

---

### Task 3: Sharing carries over to display images

**Files:**
- Modify: `supabase/migrations/034_images.sql` (append)
- Modify: `supabase/tests/034_images.test.sql`
- Modify: `src/app/shared/components/edit-access/edit-access.component.ts`
- Test: `src/app/shared/components/edit-access/edit-access.component.spec.ts`

**Interfaces:**
- Produces: `set_entity_access(p_entity_type TEXT, p_entity_id UUID, p_user_ids UUID[]) RETURNS TEXT[]` (SECURITY INVOKER, one transaction): replaces the entity's `document_access` rows with `p_user_ids`, applies the same grants/revokes to each `portrait|banner|cover|icon` image linked to it **that the caller may share** (`is_gm() OR is_entity_owner('image', id)`); returns the entity types it changed (e.g. `{person,image}`) for broadcasting.
- Produces: `copy_entity_access_to_image(p_entity_type TEXT, p_entity_id UUID, p_image_id UUID) RETURNS VOID` (SECURITY INVOKER; no-op where the caller may not share the image). Used by Task 4.

- [ ] **Step 1: DB test block** "sharing follows the entity": GM calls `set_entity_access('person', katun, ARRAY[p2])` → p2 sees katun and his portrait; again with `ARRAY[]::uuid[]` → p2 sees neither; GM unshares the portrait alone afterwards → p2 sees katun, not the portrait. p1 (owns katun, not the GM-owned banner) calls it → banner untouched, no error. `copy_entity_access_to_image` copies exactly the entity's rows.
- [ ] **Step 2: Spec** `save() calls set_entity_access and broadcasts every returned type`: mock `ApiService.rpc` resolving `{ data: ['person','image'], error: null }`; expect `rpc` called with `('set_entity_access', { p_entity_type: 'person', p_entity_id: 'id1', p_user_ids: ['u2'] })` and `broadcastAccessChange` called with `'person'` and `'image'`.
- [ ] **Step 3: Run both to verify they fail** — `run.sh 034`; `ng test --watch=false --browsers=ChromeHeadless --include='**/edit-access.component.spec.ts'`.
- [ ] **Step 4: Implement** the two functions; replace the delete+insert in `EditAccessComponent.save()` with the rpc; broadcast each returned type. Add `images: 'image'` to `ENTITY_TYPE_MAP` (`entity-type.ts`).
- [ ] **Step 5: Run to verify they pass** (same commands).
- [ ] **Step 6: Commit** — `Carry an entity's sharing over to its display images (#99)`

---

### Task 4: ImageService

**Files:**
- Create: `src/app/core/models/image.ts`
- Create: `src/app/core/services/image.service.ts`
- Test: `src/app/core/services/image.service.spec.ts`

**Interfaces:**
- Produces (`core/models/image.ts`):
  - `type ImageKind = 'scene' | 'portrait' | 'banner' | 'location' | 'combat_map' | 'icon' | 'other'`
  - `type ImageRole = 'depicts' | 'portrait' | 'banner' | 'cover' | 'icon' | 'map'`
  - `type ImageEntityType = 'person' | 'place' | 'quest' | 'note' | 'enemy' | 'achievement' | 'historic_event'`
  - `type DisplayRole = 'portrait' | 'banner' | 'cover' | 'icon'`
  - `interface ImageRecord { id: string; storagePath: string; width: number | null; height: number | null; kind: ImageKind; caption: string; owner: string; url: string; thumbUrl: string; }`
  - `interface ImageLink { imageId: string; entityType: ImageEntityType; entityId: string; role: ImageRole; }`
- Produces (`ImageService`, `providedIn: 'root'`):
  - `upload(file: File, kind: ImageKind, meta?: { caption?: string }): Promise<ImageRecord>` — `fitForRendering`, read width/height (`createImageBitmap`), sha256 (`crypto.subtle.digest`), insert row, `uploadFile(name, file, 'images', { collection: 'images', attribute: 'storage_path', id })`; on failure delete the row and any uploaded file, rethrow.
  - `findDuplicate(file: File): Promise<ImageRecord | null>` — by sha256 among visible images.
  - `link(imageId: string, entityType: ImageEntityType, entityId: string, role?: ImageRole): Promise<void>`
  - `unlink(imageId: string, entityType: ImageEntityType, entityId: string, role: ImageRole): Promise<void>`
  - `setDisplayImage(entityType: ImageEntityType, entityId: string, role: DisplayRole, imageId: string): Promise<void>` — removes the existing link of that role, links, then rpc `copy_entity_access_to_image`.
  - `clearDisplayImage(entityType: ImageEntityType, entityId: string, role: DisplayRole): Promise<void>` — unlinks only; image kept.
  - `usages(imageId: string): Promise<ImageLink[]>`
  - `delete(imageId: string): Promise<void>` — file first, then row (links cascade).
  - `updateMeta(imageId: string, meta: { caption?: string; altText?: string; credit?: string }): Promise<void>`

- [ ] **Step 1: Write failing specs** (mocks from `src/app/testing/supabase-test-helpers.ts`): `upload inserts the row with width, height, mime, bytes and sha256 and stores the path`; `rolls back the row when the upload fails` (expect a `delete().eq('id', …)` on `images` and the error rethrown); `setDisplayImage replaces the previous link of that role and copies the entity's access` (expect rpc `copy_entity_access_to_image` with `{ p_entity_type, p_entity_id, p_image_id }`); `clearDisplayImage removes the link and never the image`; `findDuplicate queries by sha256`.
- [ ] **Step 2: Run to verify they fail** — `ng test --watch=false --browsers=ChromeHeadless --include='**/image.service.spec.ts'`.
- [ ] **Step 3: Implement** the models and service.
- [ ] **Step 4: Run to verify they pass.**
- [ ] **Step 5: Commit** — `Add ImageService for uploads, links and display images (#99)`

---

### Task 5: DisplayImageService and realtime wiring

**Files:**
- Create: `src/app/core/services/display-image.service.ts`
- Test: `src/app/core/services/display-image.service.spec.ts`
- Modify: `src/app/core/services/supabase-realtime.service.ts` (`ACCESS_CONTROLLED_TABLES`)

**Interfaces:**
- Produces: `interface DisplayImage { imageId: string; path: string; width: number | null; height: number | null; }`, `type DisplayImages = Partial<Record<DisplayRole, DisplayImage>>`.
- Produces: `DisplayImageService.watch(entityType: ImageEntityType): Observable<Map<string, DisplayImages>>` — `realtime.watch('entity_display_images' as any, q => q.eq('entity_type', entityType), \`display-images-${entityType}\`, ['image_links', 'images'])`, folded into a map keyed by `entity_id`.

- [ ] **Step 1: Failing spec** `groups rows by entity and role` and `watches with image_links and images as trigger tables` (assert all four `watch` arguments).
- [ ] **Step 2: Run to verify it fails.**
- [ ] **Step 3: Implement**; in `ACCESS_CONTROLLED_TABLES` replace `scenes: 'scene'` with `images: 'image'` and add `entity_display_images: 'image'` (cast; views aren't in `TableName`).
- [ ] **Step 4: Run to verify it passes; full `ng test` still green.**
- [ ] **Step 5: Commit** — `Read display images through one watched view (#99)`

---

### Task 6: Lists read display images

**Files:**
- Modify: `src/app/people/services/people.service.ts:237`, `:360-405`
- Modify: `src/app/places/services/place.service.ts:59`, `:85-112`
- Modify: `src/app/achievements/services/achievement.service.ts:33-90`
- Modify: `src/app/enemies/services/enemy.service.ts:52`, `:196`
- Tests: the four `*.service.spec.ts`

**Interfaces:**
- Consumes: `DisplayImageService.watch(type)` (Task 5).
- Model fields stay as they are (`Person.image/imageThumb/banner`, `Place.image`, `Achievement.icon`, `Enemy.image`), so avatar, story-beat bar and pages need no change. Add `imageId` alongside each where Task 7 needs it (`Person.imageId`, `Person.bannerId`, `Place.imageId`, `Achievement.iconId`, `Enemy.imageId`).

- [ ] **Step 1: Failing specs**, per service: `takes the portrait from display images, not the image column` (row with `image: 'old.png'`, display map with `portrait.path = 'images/x/a.png'`; expect `getImageURL` called with `'images/x/a.png'`); `renders a person whose portrait is not visible` (no map entry → `image: null`, no error). Same pattern: place `cover`, achievement `icon`, enemy `cover`.
- [ ] **Step 2: Run to verify they fail.**
- [ ] **Step 3: Implement**: `combineLatest` the existing watch with `displayImages.watch('<type>')`; transforms take the map. `PlaceService.store()` keeps deleting `image`.
- [ ] **Step 4: Run to verify they pass; full `ng test` green.**
- [ ] **Step 5: Commit** — `Show portraits, covers and icons from image links (#99)`

---

### Task 7: Edit-image flow writes images and links

**Files:**
- Modify: `src/app/shared/models/edit-image-props.ts`
- Modify: `src/app/shared/components/edit-image/edit-image.component.{ts,html}`
- Modify callers: `people/components/person/person.component.ts:215-240`, `places/components/place/place.component.ts:132`, `enemies/components/enemy/enemy.component.ts:105`, `achievements/components/edit-achievement/edit-achievement.component.ts:109`
- Test: `edit-image.component.spec.ts`

**Interfaces:**
- `EditImageProps` becomes `{ target: { entityType: ImageEntityType; entityId: string; role: DisplayRole; kind: ImageKind }; cropperSettings?: ICropperSettings; imageUrl?: string; imageId?: string }` (`bucket`, `imageName`, `updateRef` removed).
- Callers: person portrait → `('person', id, 'portrait', 'portrait')`, banner → `('person', id, 'banner', 'banner')`, place → `('place', id, 'cover', 'location')`, enemy → `('enemy', id, 'cover', 'portrait')`, achievement → `('achievement', id, 'icon', 'icon')`.

- [ ] **Step 1: Failing specs**: `saving uploads an image of the target kind and sets it as the display image`; `a duplicate offers the existing image and uses it when accepted` (`findDuplicate` resolves a record; accepting calls `setDisplayImage` with its id and never `upload`); `removing clears the display image and keeps the image`.
- [ ] **Step 2: Run to verify they fail.**
- [ ] **Step 3: Implement**: save = blob from cropper → `File` → `findDuplicate` → (offer: inline notice "Dieses Bild gibt es schon." with `.btn` "Vorhandenes verwenden" / "Trotzdem hochladen") → `upload` + `setDisplayImage`. Delete button label "Bild entfernen" → `clearDisplayImage`. Update the four callers.
- [ ] **Step 4: Run to verify they pass; `npx tsc --noEmit -p tsconfig.app.json` clean.**
- [ ] **Step 5: Commit** — `Upload display images as images with links (#99)`

---

### Task 8: Scenes become images

**Files:**
- Delete: `src/app/people/services/scene.service.ts` (+ spec), `src/app/people/models/scene.ts`
- Modify: `src/app/people/models/edit-scene-props.ts`, `models/index.ts`
- Modify: `src/app/people/components/scenes/*`, `edit-scene/*`, `person/person.component.ts:139,199`
- Modify: `src/app/core/services/image.service.ts` (one method)
- Tests: `image.service.spec.ts`, `edit-scene.component.spec.ts`, `scenes.component.spec.ts`

**Interfaces:**
- Produces: `ImageService.watchTagged(entityType: ImageEntityType, entityId: string, kind?: ImageKind): Observable<TaggedImage[]>` where `TaggedImage = ImageRecord & { people: string[] }` (ids of people tagged `depicts`); watch on `images` with `image_links!inner` filtered by entity, plus a plain `image_links` embed; trigger tables `['image_links']`; cache key `tagged-${entityType}-${entityId}-${kind ?? 'all'}`.
- `EditSceneProps` → `{ image?: TaggedImage; personId?: string }`.

- [ ] **Step 1: Failing specs**: `watchTagged returns scene images tagged with the person, with all their people`; edit-scene `creating uploads a scene image and links every chosen person as depicts`; `editing writes only the tags that changed` (port the existing `SceneService.update` spec); `deleting names where the image is used and asks first` (`usages` resolves two links → confirmation text lists "Porträt von Katun"; `delete` only after confirm).
- [ ] **Step 2: Run to verify they fail.**
- [ ] **Step 3: Implement**; the scenes tab uses `watchTagged('person', id, 'scene')`. Confirmation through the app's existing confirm pattern in the popover (no `window.confirm`).
- [ ] **Step 4: Run to verify they pass; full `ng test` green.**
- [ ] **Step 5: Commit** — `Replace scenes with tagged images (#99)`

---

### Task 9: Combat map reads its image and grid from the image model

**Files:**
- Modify: `src/app/combat/services/combat-map.service.ts` (`:110-160`, `:196`, `:220-235`)
- Test: `combat-map.service.spec.ts`

**Interfaces:**
- `CombatMapService` public shape (`imageUrl`, `imagePath`, `size`, grid fields) unchanged for `CombatMapComponent`.
- Watch `combat_maps` with `select('*, image:images(id, storage_path, width, height, image_map_settings(*))')`, trigger tables `['images', 'image_map_settings']`.

- [ ] **Step 1: Failing specs**: `reads size and grid from the linked image`; `uploading a map creates a combat_map image with default grid and points the map at it` (expects `ImageService.upload(file, 'combat_map')`, insert into `image_map_settings`, update `combat_maps.image_id`); `grid edits write image_map_settings`; `removing the map clears image_id and keeps the image`.
- [ ] **Step 2: Run to verify they fail.**
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run to verify they pass.**
- [ ] **Step 5: Commit** — `Store combat maps as images with their own grid (#99)`

---

### Task 10: MCP reads images

**Files:**
- Modify: `mcp/src/tools/entities.ts:10`, the `search_entities` and `get_entity` handlers
- Test: `mcp/test/tools.integration.test.ts`

**Interfaces:**
- `ENTITY_TYPES` gains `'image'` for reading only; `create_*` / `update_draft` / `link_entities` reject it with a clear error.
- `search_entities` for `image` matches `caption` and `alt_text` (`ilike`), returns `{ id, type: 'image', name: caption || kind, kind }`. `get_entity('image', id)` returns caption, kind, credit, in-game date, URL and visible tags `[{ entity_type, entity_id, role, name }]`.

- [ ] **Step 1: Failing integration tests**: `search_entities finds an image by caption`; `get_entity returns an image with its tags`; `create tools refuse type image`.
- [ ] **Step 2: Run to verify they fail** — `bash mcp/test/integration.sh` in `node:24-bookworm` as in the memory note.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run to verify they pass**; `cd mcp && npm test` green.
- [ ] **Step 5: Commit** — `Let Claude find images by caption and tags (#99)`

---

### Task 11: Backfill script

**Files:**
- Create: `scripts/backfill-images.lib.ts`, `scripts/backfill-images.ts`, `scripts/backfill-images.lib.test.ts`
- Modify: `package.json` (script `images:backfill`; devDependency `image-size`), `scripts/run-migrations.sh` (`--images [--apply]`, mirroring `--dates`)

**Interfaces:**
- `backfillAll(store: BackfillStore, apply: boolean): Promise<BackfillReport>`; `interface BackfillStore { pending(): Promise<{ id: string; storagePath: string }[]>; download(path: string): Promise<Buffer>; update(id: string, fields: { width: number; height: number; mime: string; bytes: number; sha256: string }): Promise<void>; }`; `BackfillReport = { updated: number; failed: { id: string; reason: string }[] }`.

- [ ] **Step 1: Failing test** (run like `convert-dates.lib.test.ts`): a fake store with one 2×3 PNG buffer and one unreadable buffer → dry run writes nothing and reports 1 would-update, 1 failed; apply writes `{ width: 2, height: 3, mime: 'image/png', bytes, sha256 }`.
- [ ] **Step 2: Run to verify it fails.**
- [ ] **Step 3: Implement** with `image-size` and `crypto.createHash('sha256')`; CLI wires Supabase service-role client like `convert-dates.ts`; exit 1 only on a failed write.
- [ ] **Step 4: Run to verify it passes**; dry run against local DB lists the migrated images.
- [ ] **Step 5: Commit** — `Add the image backfill for size and checksum (#99)`

---

### Task 12: Docs and final verification

**Files:**
- Modify: `CLAUDE.md` (Key Services: ImageService, DisplayImageService; Database Schema: `034`; Realtime; deployment note for 034), `docker-compose.portainer.yml` (034 deploy sequence: backup, apply 034 alone, recreate stack, `--images` dry run then `--apply`)

- [ ] **Step 1: Update the docs.**
- [ ] **Step 2: Verify everything**: `run.sh` (all, no `FAIL`), `ng test --watch=false --browsers=ChromeHeadless` (all green, note the count), `npx tsc --noEmit -p tsconfig.app.json`, `ng build --configuration=production`, `cd mcp && npm test`, MCP integration.
- [ ] **Step 3: Manual check in the running app** (`run` skill): person portrait + banner, place cover, achievement icons, enemy image, scenes tab, combat map with grid all look as before; as a player account, a person shared with them shows the portrait, an unshared portrait shows the placeholder.
- [ ] **Step 4: Commit** — `Document the image model and its deployment (#99)`
