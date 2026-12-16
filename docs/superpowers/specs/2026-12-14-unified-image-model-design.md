# Unified image model, tagging and migration (#99)

Part 1 of the milestone "Global image gallery with tagging" (#99, #100, #101),
shipped as one PR on `feature/image-gallery`. This part lays the data model
and moves every existing image onto it; #100 (gallery) and #101 (place maps,
map picker) build on it and get their own designs.

## Why

Every feature that shows an image has its own column and upload flow. Images
can't be reused (the harbor scene can't also be the harbor's cover), a place
has one image, combat maps are bound to one fight, and only scenes can be
tagged, and only with people. Nobody can answer "which images show Katun at
the Velkaran docks?".

## Goals

- One `images` row for every uploaded image, whatever it is used for.
- One link table that tags an image with any entity and marks display roles
  (portrait, banner, cover, icon, map).
- Players see what they see today. Every image, scene or portrait alike, is
  shared through `document_access` like any other entity, so a portrait can
  be hidden from players who see its person.
- Every existing image migrated with its tags; every existing view shows the
  same images as before.
- Combat map grids belong to the map image, so #101 can reuse a map.
- Claude can find images by tag, kind and caption (read-only).

## Non-goals (this part)

- The gallery view, filters, bulk upload and bulk tagging (#100).
- Several images or maps per place, the map picker, `combat_sessions.place_id` (#101).
- Dropping the old columns and the `scenes` / `scene_people` tables: a
  follow-up migration after this PR has run in production.
- Face recognition, AI tagging, image editing beyond today's crop, sharing
  across campaigns. Tagging or uploading through MCP.

## Anti-goals

- A player sees an image, or a tag, they don't see today. In particular a
  `depicts` tag never grants access, and a tag to an entity the viewer can't
  see is hidden entirely, not shown as a label.
- A migrated image looks different, goes missing or loses a tag.
- List views (people, places, achievements) get noticeably slower.

## Constraints

- RLS enforces access; no client-side filters (CLAUDE.md). Policies get tests
  in `supabase/tests/`.
- The assistant role gets explicit read policies calling `is_assistant()`
  directly, plus `COMMENT`s, or `describe` won't list the tables.
- New tables join the `supabase_realtime` publication and the relevant
  `triggerTables`.
- Storage stays public (players aren't adversaries); hiding in the app is enough.
- Migration on production is applied by hand, file by file, before the new
  app image runs (as with 018/031).

## Approaches

- **A. Polymorphic link table, app reads display images from a view** —
  *picked.* `image_links(entity_type, entity_id, role)` like `mentions` and
  `document_access`, triggers for existence and cleanup, a view for each
  entity's display images; all readers switch to it in this PR; old columns
  stay unread until a follow-up drop. One source of truth, matches project
  conventions; touches ~50 reads in 16 files at once.
- **B. Old columns kept as a trigger-maintained copy.** Least app churn, but
  two sources of truth and only defers the switch the issue asks for.
- **C. One nullable FK column per entity type.** Real cascades, no triggers,
  but a new column per future entity type and unlike `mentions` /
  `document_access`.

## Design

### Schema (migration `034_images.sql`)

**`images`**

| column | notes |
|---|---|
| `id` UUID PK | |
| `storage_path` TEXT NOT NULL | in the tenant bucket |
| `width`, `height` INTEGER NULL | filled on upload; for migrated rows by the backfill script |
| `mime`, `bytes`, `sha256` | same; index on `sha256` (not unique) |
| `kind` enum `image_kind` | `scene`, `portrait`, `banner`, `location`, `combat_map`, `icon`, `other` |
| `caption`, `alt_text`, `credit` TEXT | `caption` is Markdown and a mention source (add to `rebuild_mentions`) |
| `in_game_day` BIGINT, `in_game_precision` | same types as `historic_events` |
| `owner_id`, `created_at`, `modified_at` | `owner_id` defaults to the uploader |

No `thumb_path`: the self-hosted stack has imgproxy enabled and
`StorageService.getImageURL(path, width)` already renders resized WebP on
request, cached by nginx. Thumbnails come from there.

No `status` column (*my call*): the issue added it for MCP drafts, but MCP
gets no image writes. Add it when it does.

**`image_map_settings`** — 1:1 with combat-map images: `image_id` PK FK
`ON DELETE CASCADE`, `grid_enabled`, `grid_size`, `grid_offset_x`,
`grid_offset_y` (same defaults and checks as `combat_maps` today).

**`image_links`** — `id`, `image_id` FK `ON DELETE CASCADE`, `entity_type`
(enum: `person`, `place`, `quest`, `note`, `enemy`, `achievement`,
`historic_event`), `entity_id`, `role` (enum: `depicts` default, `portrait`,
`banner`, `cover`, `icon`, `map`), `sort_order` INTEGER, `created_at`.

- `UNIQUE (image_id, entity_type, entity_id, role)`.
- Partial unique index: one `portrait`, `banner`, `cover`, `icon` per
  `(entity_type, entity_id, role)`.
- Index on `(entity_type, entity_id)`.
- BEFORE INSERT/UPDATE trigger: the entity exists (SECURITY DEFINER lookup).
- AFTER DELETE trigger on each of the seven entity tables removes its links.
  Images are never deleted with an entity.

**`combat_maps`** gets `image_id` (FK `images`, `ON DELETE SET NULL`); grid
comes from `image_map_settings`. The old `image`, `image_width/height` and
grid columns stay unread until the follow-up drop. (#101 builds the picker on
this; the per-session map row stays.)

**`is_entity_owner()`** gets an `image` case, so owners can share images
through `document_access`.

### Access (RLS)

`images` SELECT: owner, GM, assistant, or a `document_access` row with
`entity_type = 'image'` — the scene rule of migration 010, unchanged. No link
grants access, whatever its role. New uploads have no access rows, so players
don't see them until shared.

*Decided with the user (replacing an earlier draft where display links
granted access through their entity):* access is managed per image, so a
portrait or cover can be hidden while its person or place is visible. This
also removes the policy cycle between `images` and `image_links`. To keep
display images from drifting away from their entity:

- **Sharing follows the entity.** When the access of a person, place, quest,
  note or achievement changes (`EditAccessComponent`), the same grant or
  revoke is applied to its display images (`portrait`, `banner`, `cover`,
  `icon`) that the user may share. Afterwards a display image can still be
  unshared on its own.
- **Setting a display image copies the entity's current access** onto the
  image, where the user may share it.
- Where the user may not share the image (someone else's), nothing is copied;
  viewers without access to the image see the placeholder.
- Whether this lives in the app or in a database function is left to the
  builder; a single function that changes entity and display-image access in
  one transaction is preferred.

**Combat maps** (*my call*, to keep "players see what they see today"): an
image referenced by any `combat_maps.image_id` is readable by every signed-in
user, as `combat_maps` itself is today (`USING (true)`, migration 014);
`image_map_settings` is readable on the same terms. A `map` link to a place
still grants nothing, so a place's maps stay hidden until the GM puts one on
a fight (#101).

`image_links` SELECT: the image is readable **and** the entity is readable.
So a player never sees a tag to a hidden entity, and enemy links stay
GM-only through `enemies` RLS.

"Entity readable" is one helper, `entity_visible(type, id)`, that runs
`EXISTS (SELECT 1 FROM <table> WHERE id = …)` under the caller's RLS
(SECURITY INVOKER). `images` policies don't reference `image_links`, so there
is no policy cycle — except through the combat-map rule above, which reads
`combat_maps`, not `image_links`.

Writes:

- `images` INSERT any signed-in user (owner = caller); UPDATE/DELETE owner or GM.
- `image_links` `depicts`: image owner or GM, and the entity is visible to the
  caller (as `scene_people` today).
- Display roles and `map`: whoever may update the entity — the same rule as
  that table's update policy (owner or GM for people, places, quests, notes,
  achievements; GM for enemies and historic events) — **and** can read the
  image. A link grants no access, so it can't widen an image's audience.
- `image_map_settings`: GM only (combat maps are GM-written today).
- Assistant: read policies on all three tables, no writes. `COMMENT`s on the
  tables and on `kind` / `role`.

Storage: uploads go to `images/<image id>/<name>-<nanoid>.<ext>`; a storage
policy lets the image's owner (or a GM) write in that folder, written with
`objects.name`. Migrated files keep their paths; no files move.

### Data migration (same migration file, plain SQL)

| source | image `kind` | link |
|---|---|---|
| `scenes` (+ `scene_people`) | `scene`, **same id**, caption kept | `depicts` per person |
| `people.image` | `portrait` | `portrait` |
| `people.banner` | `banner` | `banner` |
| `places.image` | `location` | `cover` |
| `achievements.icon` | `icon` | `icon` |
| `enemies.image` | `portrait` | `cover` (GM-only via enemy RLS) |
| `combat_maps.image` | `combat_map`, width/height copied | none; `image_map_settings` from its grid; `combat_maps.image_id` set |

- `document_access` rows with `entity_type = 'scene'` become `'image'` (ids
  are kept, so nothing else changes).
- Every migrated display image (portrait, banner, place cover, achievement
  icon) gets a copy of its entity's `document_access` rows, so players see
  exactly the images they see today. Enemy images and combat maps get none
  (GM-only and the combat-map rule respectively). Count checks cover these
  rows too.
- One image row per distinct storage path; a path used twice gets two links.
- Owner of a migrated image: the scene's owner for scenes, the entity's owner
  otherwise (`auth.uid()` is NULL in psql). Combat maps: the session's owner,
  or a GM if none.
- Empty strings and NULLs are skipped. The migration ends with count checks
  that `RAISE` if source and target counts differ, so a bad run rolls back.

**Backfill script** `scripts/backfill-images.ts` (`npm run images:backfill`,
dry run by default, `--apply` to write; same shape as `convert-dates.ts`):
downloads each image without `width`, fills `width`, `height`, `mime`,
`bytes`, `sha256`. Until it has run, views fall back to unknown dimensions
(today's behavior). Added to `run-migrations.sh` like `--dates`.

### App

- **`ImageService`** (core): upload (fit for rendering, compute sha256 with
  SubtleCrypto, read width/height, insert row, upload file, insert link),
  find duplicate by sha256 among visible images, update metadata, link /
  unlink / set display role, delete (lists its links first).
- **Display images in list views** come from a view `entity_display_images`
  (`entity_type, entity_id, role, image_id, storage_path, width, height`),
  security-invoker so RLS applies, fetched once per list and joined in the
  service — not embedded per row. `PeopleService`, `PlaceService`,
  `EnemyService`, achievements and the story-beat bar switch from the
  columns to it; `image_links` goes into their `triggerTables`.
- **Upload flows** (`EditImageComponent`, the cropper) keep their look; they
  now create an image with the right kind and link it with the right role.
  Uploading a file whose sha256 matches an image the user can see offers that
  image instead.
- **Removing a display image unlinks it; the image stays** (*my call*): with a
  gallery coming, it remains findable and reusable. Deleting an image is a
  separate action that names where it is used and asks first.
- **Scenes**: the person page's scenes tab shows images of kind `scene`
  linked `depicts` to the person; `EditSceneComponent` edits an image's
  caption and people tags. `SceneService` is replaced by `ImageService`;
  realtime maps `images` / `image_links` instead of `scenes`.
- **Combat map**: `CombatMapService` reads the map image and grid through
  `combat_maps.image_id` + `image_map_settings`; uploading a map creates a
  `combat_map` image with default grid; grid edits write `image_map_settings`.

### MCP (read-only)

Read policies make `images` / `image_links` available to `describe` and
`query`. `search_entities` gains kind `image`, matching caption and alt
text, and `get_entity` returns an image with its visible tags, so Claude can
answer "which scenes show Tau?".

### Tests

- `supabase/tests/images.test.sql`: player can't read an unshared image;
  shared via `document_access` can; the portrait of a readable person is
  hidden without its own access row (no link grants access); a fight's map
  is readable by every signed-in user; links to hidden entities are
  invisible; enemy links GM-only; uniqueness of display roles; entity delete
  removes links, keeps image; player can't set the portrait of someone else's
  person, nor link an image they can't read; changing an entity's access
  carries over to its display images.
- A migration test: fixtures with old columns filled, counts and links after 034.
- Specs for `ImageService` and the switched services; existing specs updated.

## Deployment

Back up; apply `034_images.sql` alone; recreate stack (app + MCP) on the new
image; run `images:backfill` dry run, then `--apply`. Record in
`docker-compose.portainer.yml` and CLAUDE.md.

## Left to the builder

- Exact SQL shape of `entity_visible` and of the access carry-over.
- View vs. per-type query details for display images, as long as list views
  make one extra query, not one per row.
- Component structure of the scene editor rewrite.
- Whether `historic_event` links get any UI now (schema only is fine).
