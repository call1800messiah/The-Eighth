# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

TheEighth is an Angular 22 application for managing tabletop RPG campaigns. It uses **Supabase** (PostgreSQL + Auth + Storage + Realtime) as the backend and supports multi-tenant deployments for different game systems (e.g. The Dark Eye 5th edition, custom systems).

`the-eighth` is the active campaign. Prioritize its needs when making feature decisions and keep `tde5` compatible. Use the single-campaign model for current work. When a feature relies on that model, record the assumption and what will need to change for multi-campaign support in the feature's design notes.

**UI redesign in progress** (GitHub milestone "UI redesign", issues #106–#124): all redesign work goes to the branch `redesign`, PRs into `redesign`, never into `development`, and it is released once. `development` is frozen meanwhile: bug fixes only, each merged into `redesign` right away. Migrations on `redesign` add only, nothing is dropped or renamed. Before every redesign PR run `npx tsc --noEmit -p tsconfig.app.json`, `ng test --watch=false --browsers=ChromeHeadless` and `ng build`.

The app was migrated from Firebase/Firestore. Some Firebase-era naming survives in the code — `DataService` still takes a `collection` argument that is really a table name, and the `*DB` model interfaces still carry `access`/`owner` fields that `DataService.store()` strips before writing. Treat these as historical, not as a second backend.

## Common Commands

### Development
```bash
# Start dev server (http://127.0.0.1:4200; bound to 127.0.0.1 in angular.json
# because Spotify login only accepts that host, localhost still reaches it)
ng serve
# or
npm start

# Build for production
ng build --configuration=production

# Run all tests
ng test

# Run a single test file
ng test --include='**/path/to/file.spec.ts'

# Headless, single run (what CI-style checks use)
ng test --watch=false --browsers=ChromeHeadless

# Regenerate the design tokens (src/scss/tokens/) after docs/design/tokens.json
# changes; --check fails when the committed files are stale
npm run tokens
npm run tokens -- --check

# Type-check without emitting
npx tsc --noEmit -p tsconfig.app.json
```

There is no linter: the old tslint target has been removed and eslint is not
installed. Migrating to `@angular-eslint` is outstanding; until then use
`tsc --noEmit` as the static check. There are no e2e tests either (Protractor
was removed).

`tsc --noEmit` and the Karma build do not type-check templates strictly, so a
template error (e.g. indexing with an `unknown` value) passes both and only
fails `ng build` / `ng serve`. Run `ng build` as part of a final review before
merging; it is not needed for every intermediate step.

### Database
```bash
# Apply schema to a fresh Supabase instance (from the deploy root on the server)
bash scripts/run-migrations.sh --schema

# Data + storage + validation
bash scripts/run-migrations.sh

# After migration 018 (structured dates): convert the old date text.
# Dry run first (lists rows that cannot convert), then apply
npm run dates:convert
npm run dates:convert -- --apply

# One-off cleanup of the rule data (#121): attributes in capitals, categories merged
npm run rules:clean
npm run rules:clean -- --apply

# Local: reset and reseed
npm run db:reset

# RLS / trigger tests on a throwaway local Postgres (no Docker, no Supabase)
bash supabase/tests/run.sh
```

`supabase/tests/run.sh` applies `shim.sql` (just enough Supabase: API roles, `auth.uid()`, a storage stub), every migration with plain `psql -f`, and `fixtures.sql` (a GM, two players, the Claude user), then each `*.test.sql` in a rolled-back transaction. Use the `test.login()`, `test.eq()`, `test.denied()` and `test.affected()` helpers. Policy changes get a test here.

### Deployment
The app is deployed as a Docker image alongside a separately-managed Supabase stack — **not** to Firebase Hosting.

```bash
# 1. Build the image and the deploy archive
powershell -File scripts/package-for-deploy.ps1   # Windows
bash scripts/package-for-deploy.sh                # Linux

# 2. Copy the-eighth-app.tar + the-eighth-deploy-*.tar to the server
# 3. On the server
docker load -i the-eighth-app.tar
tar xf the-eighth-deploy-*.tar
# 4. Create/update the Portainer stack from docker-compose.portainer.yml
```

See `docker-compose.portainer.yml` for the full server-side sequence, and `deploy/supabase/` for the Supabase stack itself.

`the-eighth-app.tar` holds both images, the app and the MCP server (`mcp/`). The MCP server needs a one-time `bash scripts/create-mcp-user.sh <email>` and four stack variables (see `mcp/README.md`); until then it answers 503 and the app is unaffected.

**Migrations 031 and 032 on an existing database**: apply them one file at a time (`031` adds enum values without using them, so it must commit before `032` runs). Apply both before recreating the stack on the new image: the app reads `rules_config.combat_roll_rules` when it loads the enemy schema, so the enemy library, the "Werte" stat block and the health states break if the image runs before 031.

**Migration 034 on an existing database** (images and image links): back up, apply only `034_images.sql` with `psql -1 -v ON_ERROR_STOP=1` (it moves every existing image and aborts without changes if a count does not match), recreate the stack (app and MCP server), then run `bash scripts/run-migrations.sh --images` (dry run) and `--images --apply` to fill image sizes. The exact commands are in `docker-compose.portainer.yml`.

**Migration 037 on an existing database** (Spotify connections, additive): apply only `037_spotify_connections.sql` with `psql -1 -v ON_ERROR_STOP=1`, before or after recreating the stack (an image running before 037 just reads as not connected). `environment.prod.ts` needs `spotify.clientId` under the tenant before the image is built.

**Migration 038 on an existing database** (`change_entities_access()`, additive): apply only `038_change_entities_access.sql` with `psql -1 -v ON_ERROR_STOP=1`, before recreating the stack on an image that uses it (the gallery's access for several images).

**Migration 039 on an existing database** (`pinned_rules`, additive): apply only `039_pinned_rules.sql` with `psql -1 -v ON_ERROR_STOP=1`, before recreating the stack on an image that uses it (pins in the values component).

**Migration 040 on an existing database** (shared character stats, additive): apply only `040_view_stats.sql` with `psql -1 -v ON_ERROR_STOP=1`. The presentation flag `users.view_stats` defaults to false. Without the migration the app treats it as false.

**Migration 041 on an existing database** (combat turns, additive): apply only `041_combat_turns.sql` with `psql -1 -v ON_ERROR_STOP=1`, before recreating the stack on an image that uses it (the combat view reads the new columns).

**Migrations 042, 043 and 044 on an existing database** (text size, own initiative, revealed enemies; all additive): apply `042_text_size.sql`, `043_own_initiative.sql` and `044_revealed_enemies.sql` one at a time with `psql -1 -v ON_ERROR_STOP=1`, before recreating the stack on an image that uses them.

**Migration 045 on an existing database** (deleting unused rules, additive): apply only `045_delete_unused_rule.sql` with `psql -1 -v ON_ERROR_STOP=1`, before recreating the stack on an image that uses it. Then clean up the rule data once: `bash scripts/run-migrations.sh --rules` (dry run, lists every change), back up, then `--rules --apply`.

**Migration 046 on an existing database** (people pinned to the Übersicht, additive): apply only `046_person_pins.sql` with `psql -1 -v ON_ERROR_STOP=1`, before recreating the stack on an image that uses it. Without it the app shows no pins and pinning fails with a toast.

**Migration 018 on an existing database** (structured in-game dates; `--schema` replays from 001 and is for fresh databases only): after `docker load`, (1) back up the database, since 018 has no down migration and the backup is the rollback; (2) apply only `018_structured_dates.sql` with `docker exec -i supabase-db psql … -1 -v ON_ERROR_STOP=1`; (3) recreate the stack, app and MCP server together, because either one on its old image breaks saving or reading dates; (4) convert the old date text with `bash scripts/run-migrations.sh --dates` (dry run), then `--dates --apply`. The app shows the old text until step 4. The exact commands are in `docker-compose.portainer.yml`.

The archive leaves out the Firebase service account key and the user password files (`data/user-credentials.json`, `data/export/_user_credentials.json`). Only a first-time Firestore migration needs them: pass `-IncludeMigrationSecrets` / `--include-migration-secrets` for that, and delete them from the server afterwards.

The site is public, behind Nginx Proxy Manager on the same Docker host, which terminates TLS. The app's nginx (`docker/nginx.conf`) takes the client IP from `X-Forwarded-For` only for Docker-range sources, rate-limits the GoTrue password and mail endpoints, and sets the security headers from `docker/security-headers.conf`. Any `location` that calls `add_header` must `include` that file again, because nginx drops inherited headers in that case.

## Setup Requirements

### Environment Configuration
1. Create `.env` in the root:
   ```
   NG_APP_TENANT=YOUR_TENANT_NAME
   ```

2. Create `src/environments/environment.ts` (gitignored):
   ```typescript
   export const environment = {
     name: 'dev',
     production: false,
     tenant: process.env.NG_APP_TENANT.trim(),
     tenantData: {
       YOUR_TENANT_NAME: {
         supabase: {
           url: 'http://127.0.0.1:55431',
           anonKey: 'sb_publishable_...',
         },
         // optional: switches on Spotify play links (see *Spotify*)
         spotify: { clientId: '...' },
       },
     },
   };
   ```

3. For production, `src/environments/environment.prod.ts` has the same shape with `production: true`. Leave `supabase.url` **empty** there: the client falls back to `window.location.origin`, and the app's own nginx reverse-proxies `/rest/v1/`, `/auth/v1/`, `/realtime/v1/` and `/storage/v1/` to the Supabase gateway. That keeps the browser on a single origin with no public Supabase hostname. The anon key is baked in at build time from `deploy/supabase/.env`.

`NG_APP_*` variables are inlined at build time by `@ngx-env/builder`. The build is esbuild-based, which only substitutes variables that are set, so `angular.json` sets `ngxEnv.define` to `process.env`: that replaces the whole object, and an unset variable reads as `undefined` instead of leaving a `process.env` reference that throws in the browser.

## Architecture

### Multi-Tenant System
- **Tenant selection**: `NG_APP_TENANT` in `.env`
- **Supabase config**: `environment.tenantData[environment.tenant].supabase`
- **Tenant-specific assets**:
  - Rules JSON: `assets/{tenant}/rules.json`
  - Styles: `src/scss/{tenant}.scss` (loaded globally in angular.json)
  - Body class: `document.body.classList.add(environment.tenant)`
  - Storage bucket: named after the tenant (`StorageService.bucket`)
- **Known tenants**: `tde5` (The Dark Eye 5e), `the-eighth` (custom system)

### Module Organization
- **CoreModule**: Singleton services (Api, Auth, Data, Config, Mention, Navigation, Popover, Realtime, Storage, Toast, User, Util), the Supabase client provider, app-wide layout (`AppShellComponent`, `PanelComponent`, Toast)
- **SharedModule**: Reusable components, directives, pipes
- **Feature Modules**: Lazy-loaded via routing (achievements, auth, combat (incl. the battle map), dice, drafts (nav entry "Entwürfe"), enemies (nav entry "Gegner": the library for GMs, revealed types for players), flow, gallery (nav entry "Galerie"), inventory, notes, overview, people, places, projects, quests, rules, settings (everyone, "Einstellungen" in the rail's account block: name, password, text size; for GMs also Spotify, the campaign's name and the members))
- **StoryBeatsModule**: not routed; FlowModule imports it for the `StoryBeatBarComponent` on the flow view. GM-only spotlight tracker (see below)

### Supabase Client
Created once in `src/app/core/providers/supabase.provider.ts` and injected via the `SUPABASE_CLIENT` token. Typed with `Database` from `src/types/supabase.ts` (generated from the schema). The auth `storageKey` is per-tenant. Don't pass a `lock` option: auth-js coordinates refreshes without the Web Locks API since 2.107 (the old cause of `NavigatorLockAcquireTimeoutError` across tabs), and the option is deprecated.

### Key Services

#### Core Services (`src/app/core/services/`)
- **ApiService**: Thin wrapper over the Supabase client — `from(table)`, `rpc(fn, args)`, `storage`, `login()`, `logout()`, `getAuthState()`
- **AuthService**: Auth state via BehaviorSubject `user$`, combining the Supabase session with the `users` row
- **DataService**: CRUD with owner handling; `store()` strips the Firebase-era `access`, `collection` and `isPrivate` fields, maps `owner` → `owner_id`, and defaults `owner_id` to the current user on insert
- **RealtimeService** (`supabase-realtime.service.ts`): Wraps Supabase realtime as `watch()` / `watchOne()`, with a re-fetch-on-change model
- **UserService**: User directory from the `users` table
- **StorageService**: Supabase Storage upload/download against the tenant bucket. Uploads for an entity go to `<folder>/<entity id>/<name>-<nanoid>.<ext>`: the unique name gives replacements a new URL (so realtime and the browser cache pick them up), and the storage policies (migration 006) let the entity's owner write inside its folder. Inside storage policy subqueries, write `objects.name` — `people`/`places` have their own `name` column that an unqualified `name` resolves to.
- **ConfigService**: App config, sidebar state (localStorage), ID generation (nanoid)
- **ToastService** (`toast.service.ts`, shown by `core/components/toast/`): short messages (optionally with a link) that go away on their own, for things the user did not open a dialog for; the Spotify buttons use it for what went wrong.
- **ImageService** / **DisplayImageService**: every uploaded image is an `images` row (migration 034), shown on entities through `image_links` (see *Images* below). `ImageService` uploads (row first at `images/<id>/<kind>-<nanoid>.<ext>`, then the file), links and tags (also many images at once), sets display images through `set_display_image()` and deletes. `GalleryService` searches images through `search_images()` and signals changes, for the gallery and the image strips. `DisplayImageService.watch(type)` reads every portrait, banner, cover and icon of one entity type from the `entity_display_images` view in one query; people, places, achievements and enemies combine their watch with it
- **MentionService**: What the rich-text editor can mention (id + name of people, places, quests and notes, fetched lean and RLS-scoped), how each mention should look to the viewer (`resolve()`), and backlinks (`getBacklinks()`). See *Rich Text* below
- **PanelService** (`panel.service.ts`): what the shell's right panel shows, as signals: a rule detail, one tool (Suche, Held, Würfeln, Würfe, Sounds; Notizen opens the new-note form) or one edit form. Same tool again closes it; navigating does not; everything closes on sign-out or a change of user, an open form also when the GM changes. A form is never discarded by accident: tool clicks are refused while it is open (with a toast), and Escape and a tap outside a sheet close only tools and the nav sheet; a form closes through its own buttons or the panel's ×. **PopoverService** keeps `showPopover()` / `dismissPopover()` for its callers and opens their forms in the panel
- **LookupService** (`lookup.service.ts`): query, type chip and trail of the Suche tool (see *Session flow and Suche* below)
- **LiveSessionService**: the running story-beat session (GM only, RLS), for the shell's Live chip and the dot beside Sessions
- **NavigationService**: page title and back link for the shell's title line (`setPageLabel(title, backLink?)`); the nav rail's groups are `navGroups(isGM)` in `core/models/nav-groups.ts`
- **UtilService**: unchanged from before the migration

#### Feature Services
- **PeopleService**: Deserializes people + places + rules, resolves relationships and rule references, and writes capabilities to their junction tables
- **RulesService**: Static rules from `assets/{tenant}/rules.json` + dynamic rules from the `rules` table
- **CombatService**, **CampaignService**, **TimelineService**, **FlowService**: per-feature CRUD
- **StoryBeatService**: GM-only spotlight tracker. Sessions and beats live in `beat_sessions` / `story_beats` (migration 011). A flow has one session, created the first time it is started and then either running or stopped (`paused_at` set); there is no end state. Anything that needs a timestamp goes through the database functions (`start_beat_session`, `stop_beat_session`, `stop_idle_beat_session`, `log_story_beat`) via `ApiService.rpc()`, so the session clock runs on database time; `beat-clock.ts` only extrapolates between ticks. Idle time is measured on that clock, which stops while the session is stopped. The open tracker has the database check once a minute for a session with no start or beat in four hours, which it stops as of when the four hours were up

### State Management Pattern
- **No NgRx/Akita**: RxJS BehaviorSubjects in services
- **Data flow**: RealtimeService → Feature Services (deserialize/transform/combine) → BehaviorSubjects → Components
- **Reactive composition**: `combineLatest` / `withLatestFrom`

### Rich Text
Every long text field is **Markdown** in its existing `TEXT` column; there is no separate rich-text format. Texts written before the editor are plain text, which reads as Markdown.

- **Editing**: `<app-rich-text-editor formControlName="…" inputId="…">` (Tiptap) replaces every textarea. It is a `ControlValueAccessor` whose value is Markdown, and it only emits once the user edits, so opening a form never rewrites an old text. Tiptap is loaded on demand from `shared/markdown/editor.ts`, keeping ProseMirror out of the initial bundle; specs `await component.ready`. The editor and `app-date-input` have the new design and also work inside an old `.form-group`.
- **Displaying**: `<app-markdown [text]="…">` renders through `shared/markdown/markdown-renderer.ts` (marked + DOMPurify). Raw HTML in a text is shown as text, remote images are not loaded. Where a link can't go (inside an `<a>`, one-line previews), use the `plainText` pipe / `markdownToPlainText()`.
- **Line breaks**: both sides use `breaks: true`, and the editor writes a hard break as a bare `\n`, so existing plain text round-trips byte for byte.
- **Mentions**: `[Label](mention:<person|place|quest|note|enemy>/<uuid>)`, typed with `@` in the editor. The label is the name when written; the renderer shows the current name as a link if the viewer can see the target, the stored label as plain text if not, and the label struck through if the target was deleted (`mention_targets_exist()` tells hidden from deleted). Notes have no page, so their links go to `/notes?note=<id>`, which highlights the note.
- **Backlinks**: the `mentions` table (migration 012) is rebuilt by triggers on every write of a text column, whoever writes it (app, MCP server, SQL). Clients cannot write it. A mention row is visible to whoever can see its source row. Adding a new text column means adding it to the `rebuild_mentions` trigger of its table (dotted paths reach into JSONB, e.g. `metadata.variants`). `<app-backlinks>` lists them on person, place, quest and note views.

### Images
One `images` table for every uploaded image (migration 034); design in `docs/superpowers/specs/2026-12-14-unified-image-model-design.md`. Milestone "Global image gallery with tagging" (#99 model, #100 gallery, #101 place maps).

- `image_links(image_id, entity_type, entity_id, role)` tags an image with a person, place, quest, note, enemy, achievement or historic event. `role` is `depicts` (a plain tag) or a display role: `portrait`, `banner`, `cover`, `icon` (at most one each per entity), or `map`. Triggers check the entity exists and remove its links when it is deleted; deleting an entity never deletes an image.
- **Access is per image**, through `document_access` with `entity_type = 'image'`, like scenes before. No link grants access: a portrait can be hidden while its person is visible. `set_entity_access()` (used by `EditAccessComponent` for every entity type) applies a grant or revoke on an entity to its display images too, but only the users added or removed in that call, so a portrait unshared on its own stays unshared; a revoke skips a user who still sees the image as the display image of another entity (`image_displayed_elsewhere()`). Setting a display image copies the entity's current access onto it, and gives the entity's owner a row when they don't own the image. To share or unshare one image apart from its entity, "Zugriff regeln" in the image editor (`EditImageComponent`, GM or image owner) or on a scene opens `EditAccessComponent` for the image itself. The one exception: an image used as a fight's map (`combat_maps.image_id`) is readable by every signed-in user.
- Removing a display image only unlinks it; deleting an image (`DeleteImageComponent`) lists where it is used first, through `image_usages()`, which also sees links to entities hidden from the viewer and fights that show it as their map.
- **Gallery** (`/gallery`, GalleryModule, #100): every image the viewer may see, through `search_images()` (migration 035), which filters by kind, by several tags (AND, a place or quest tag optionally with its sub-places and sub-quests through `parent_id`), untagged (no link at all) and, for GMs, shared or hidden (a fight's map counts as shared: every signed-in user reads it), sorts by upload or in-game date and pages (at most 200 per call, so the gallery reloads a page at a time). `p_display_first` puts the first tag's display images first, for the image strips. It is SECURITY INVOKER, so RLS decides every image and link; the gallery shows no counts. The filter lives in the URL (`gallery-filter.ts`: `?kind=scene,portrait&tag=person:<id>&sub=0&untagged=1&visible=hidden&sort=ingame`), so a filtered gallery can be linked. Tags are picked with `<app-tag-picker>` (shared) from `TagTargetService`: the mention targets plus achievements. Uploading (`UploadImagesComponent`, shared: several files picked, dropped or pasted, one kind, the same tags; a file already stored gets the tags instead of a second copy) starts pre-set from where it was opened. The lightbox (`LightboxComponent`, standalone, also used by `ui-image-widget`, the person's Bilder tab and wherever else an image opens over its page) lets the owner or a GM tag, edit caption, alt text, credit and in-game date, share and delete, and a GM set a display role; "Auswählen" tags or untags a selection in one request (`ImageService.tagImages()` / `untagImages()`) and sets its access (`ui-access-popover`); only images the viewer may edit can be selected. The selection is a signal replaced on every change: the popover reads the access again whenever it gets a new `ids` array.
- Thumbnails are not stored: `StorageService.getImageURL()` renders them through imgproxy. Show them in an `<img appImageFallback>`, never as a CSS background: it loads the original when imgproxy cannot render one (a very large map).
- `sha256` is the hash of the file the user picked (before `fitForRendering`), so re-uploading it offers the existing image; `bytes`/`mime` describe the stored file.
- Scenes are images of kind `scene` tagged `depicts` with people; the old scene list and editor on the person page are gone. Place and quest pages show `ui-image-widget` (its strip layout is for note cards); the enemy page still shows `<app-image-strip>` beside the backlinks: the entity's display images first, then every image tagged with it, each opening the gallery filtered on the entity (`?open=<id>` opens one image); with a single image it shows no thumbnail, only the gallery link; images added there are tagged with the entity. Achievements have no page and no strip.
- The old columns (`people.image`, `people.banner`, `places.image`, `achievements.icon`, `enemies.image`, `combat_maps.image`/`image_width`/`image_height`) and the `scenes` / `scene_people` tables are no longer read. A follow-up migration drops them, and should also delete leftover `document_access` rows with `entity_type = 'scene'` (orphans of deleted scenes).
- After applying 034 to an existing database, `scripts/backfill-images.ts` fills width, height, type, bytes and checksum of the migrated images (`run-migrations.sh --images`, then `--images --apply`).

### Combat Map
The combat page switches between cards and map ("Karten | Karte", remembered in localStorage): `CombatMapComponent` draws the running session's map with Konva (only in the lazy combat chunk). Data lives in `combat_maps` (one per combat session: image, size, grid) and `combat_tokens` (one per placed combatant), migration 014.

- Everyone signed in sees it live and pans/zooms their own view; **only GMs write** (RLS): pick, upload or remove the image (raster only), set up the grid, move tokens.
- The map image is an `images` row of kind `combat_map` referenced by `combat_maps.image_id`; its grid lives in `image_map_settings` (1:1 with the image), so a map keeps its grid wherever it is used. A map without an image keeps its grid on the `combat_maps` row. Removing the image only unlinks it. Map uploads keep their full resolution (`ImageService.upload(..., { keepSize: true })`); one too large for imgproxy is served as stored.
- "Karte wählen" (`CombatMapPickerComponent`, #101) picks any stored combat map: images of kind `combat_map` tagged with the fight's place or a sub-place first, then all others, through `search_images()`. The picker's place field sets `combat_sessions.place_id` (optional, migration 036). A map uploaded there is tagged `map` with that place; a file already stored as a combat map is that map again, so a map used in several fights is stored once. Picking an image without `image_map_settings` gives it the default grid. Switching maps keeps the tokens' positions; "Aufstellung zurücksetzen" deletes the fight's `combat_tokens`, sending everyone back to the staging row; it and "Ohne Kartenbild spielen" are in the picker.
- Coordinates are map pixels (the image's own, or a blank 1600×1000 area). Geometry (snap, staging row, fit, zoom) is pure code in `combat/map/geometry.ts`.
- Combatants without a `combat_tokens` row stand in a staging row along the top, computed the same way on every device; dragging one stores it.
- Players see the whole image: no fog of war, so no maps with spoilers. Also out of scope for now: line of sight, measuring, players moving tokens.
- Konva runs outside Angular's zone; set state that the template shows inside `zone.run()` or follow it with `markForCheck()`.

### Combat page and turns (#113, #114)

Design in `docs/superpowers/specs/2026-12-28-redesign-combat-design.md`. The combat components are standalone and OnPush.

- What a viewer sees of a combatant (name, numbers or rough state, who may roll) is decided in `combat/combatant-view.ts` for cards, order list, map and panel alike; use it for anything new. Everything a fight changes is edited on the card (`app-combatant`): players change energies, initiative and states of their own characters (`canPlay`), the rest is for GMs. Clicking the name opens `CombatantPanelComponent` through `PanelService.openView()`: a component in the panel that is no form, so it closes like a tool, and a form opened from it returns to it. It gets only the id and reads live data. "Hinzufügen" and "In den Kampf" on an enemy's page open `AddCombatantsComponent`.
- Turns (migration 041) are on `combat_sessions` (`round`, `active_combatant_id`, `turn_history`) and `combatants.has_acted`, and change only through `next_turn()`, `previous_turn()` (up to 20 steps) and `restart_turns()`, GM only. The order is initiative, then id; who is `active = false` comes last and is skipped; who joins mid-round acts from the next round. `byTurnOrder` in `CombatService` must stay the same order as in the database.
- State modifiers are pure code in `combat/state-modifiers.ts`, for card and panel: every penalty is negative, `rules.json` stores a wound's modifiers per wound and the app multiplies them by the level (dice are named, "je Wunde", not multiplied), of several levels of one wound only the highest counts, and a "Summe" line adds up two or more states. They are shown, never applied to a roll by themselves.
- A player's initiative roll (Kampf tab, or Held while the character is in the fight) sets the combatant's initiative at once; otherwise it is only logged. Migration 043 enforces own characters only.
- Players on phones and tablets get their own character with its attacks first, then the order list.
- Single-campaign assumption: one running fight (`combat_sessions.is_active`), created on first use; multi-campaign support must scope it by campaign.

### Enemies in combat (#83)
GMs add library enemies to a combat session from the combat view; design in `docs/superpowers/specs/2026-12-08-enemies-in-combat-design.md`.

- A combatant from the library has `combatants.enemy_id` and `stats`: a per-instance snapshot of the resolved stat block. "Werte bearbeiten" edits that snapshot (shared `app-stat-fields`, also used by the enemy edit form); the library enemy is never touched.
- `add_enemy_combatants()` (migration 029) is GM-only: names are numbered, continuing per session, and combatants, attributes and tokens are written in one transaction. The app resolves the stats, rolls INI (`rollDice`) and places the tokens (`placeAround`) before calling it.
- Migration 030 triggers copy a person combatant's pool attributes (lep, aup, asp, kep) into `combatant_attributes` and keep them in sync, so players get an NPC's LE for the health state.
- Players see a health state (`combat/health.ts`, thresholds in `rules_config.health_thresholds`, three strictly descending percentages, default [75, 50, 25], read through `EnemySchemaService.getHealthThresholds()`) instead of numbers for enemies and NPCs; PCs keep their bars. This is hidden in the UI only, by decision: players are not treated as attackers. GMs get the stat block in the combatant panel.

### Combat rolls (#84)
Attack, parry and damage rolls from the combatant card; design in `docs/superpowers/specs/2026-12-08-attack-rolls-design.md`.

- A PC's weapons are `combat_stats.attacks`; players edit their own PC's on the person "Kampf" tab (`EditAttacksComponent`, `PeopleService.updateAttacks`). `<app-attacks>` shows AT, PA and TP with the last check, its confirmation and the targets, in the combatant panel, the Held panel and the person's "Kampf" tab; `AttackRollService` rolls and keeps the last check and damage per attacker, so all three show the same.
- Which d20 results are a critical or a fumble, their labels and whether they need confirming are `rules_config.combat_roll_rules` (read through `EnemySchemaService.getCombatRollRules()`). Hit zones are `rules.json` `hitLocations`; TP is the weapon's `tp` expression. The pure logic is in `combat/attack-rolls.ts` and `core/services/combat-roll-rules.ts`. A critical always succeeds and a fumble always fails, whatever the modifiers say.
- Two modifiers: the shared roll modifier (+N is easier, on the check) and TP ± (on the damage).
- Rolls stay in `rolls`, so who sees a roll is unchanged. A damage roll with a name is weapon damage (`DiceRollerService.transformRoll`).
- Damage against a target is a request on the roll (`damage_status`, `target_combatant_id`): `DamageRequestService` sends and watches it, and `DamageRequestsComponent` shows the GM a prompt above the combatants. The GM's own damage is sent and applied at once. Confirming calls `apply_damage()`; only a pending request can be rejected.

### Claude (MCP server)
`mcp/` is a separate Node service (own `package.json`, image `the-eighth-mcp`, same Portainer stack) that lets Claude read the campaign and create **drafts** of people, places, quests and enemies (and NPCs from enemies). See `mcp/README.md`. Images are read-only for Claude: `search_entities` with `types: ["image"]` finds them by caption, `get_entity` returns one with its tags.

- It acts as one dedicated Supabase user with the `assistant` role (migration 013), never as a person. RLS lets that role read what a GM reads and write only its own drafts (`status = 'draft'`) plus their info boxes, family links, attributes and feats; every other table refuses its writes through RESTRICTIVE policies. **A table added later gets no assistant policies**, so the assistant can neither read nor write it until a migration says so.
- Reading goes beyond people, places and quests: `describe` lists every table the assistant has a read policy on (`assistant_schema()`, migrations 015 and 016, with the tables' and columns' `COMMENT`s as meanings; describing one table adds, for a few free-text columns such as `person_tags.tag`, the values in use with counts from `assistant_column_values()`, since PostgREST has no `DISTINCT`). A table is listed only if a PERMISSIVE read policy calls `is_assistant()` directly, so write the assistant's read policy that way, not through a helper function, and `query` reads any of them through PostgREST (select with embedding, filters, counts). The `mcp_*` OAuth tables are readable by that user, because the OAuth server needs them, so the tools refuse them instead of the database.
- Drafts are hidden from everyone but GMs and the assistant. GMs review them at `/drafts` (DraftsModule, `DraftsService`) or through `<app-draft-banner>` on the entity page; `publish_draft()` / `discard_draft()` do the work. Lists mark drafts with `.draft-tag`.
- OAuth 2.1 for claude.ai/Claude Code, with a GM login as the approval step (`approve_mcp_grant()` runs under the GM's session). Connections (`mcp_grants`) are listed and revoked on `/drafts`.
- The app's nginx proxies `/mcp`, `/mcp/…` and `/.well-known/oauth-*` to it. Keep those paths free in the Angular router.

### Spotify (#98)
Play links; design in `docs/superpowers/specs/2026-12-18-spotify-play-links-design.md`.

- A play link is an ordinary Markdown link `[Title – Artist](https://open.spotify.com/<track|album|playlist>/<id>)` (`shared/markdown/spotify-links.ts`), so a text stays readable anywhere and old hand-written Spotify links become chips labelled with their own text. The renderer draws it as a chip; **only a connected GM** gets play and queue buttons (players see plain labels and the browser makes no `spotify.com` request for them). Pasting a Spotify URL into the editor turns it into a chip (`SpotifyLinkNode` in `editor-extensions.ts`) after a lookup of the title.
- `core/services/spotify/`: `spotify-config.ts` (the client ID from `environment.tenantData[tenant].spotify?.clientId`, injected as `SPOTIFY_CLIENT_ID`; none means the feature is off), `spotify-auth.service.ts` (PKCE login, access token refresh and refresh token rotation, cleared when the user changes) and `spotify.service.ts` (play on the active device, then set repeat: a track repeats on its own, an album or playlist as a whole, set again on every play because repeat is a player setting; queue, lookups through the Web API with oEmbed as fallback, error copy for toasts). No client secret exists; the client ID is public.
- The refresh token lives in `spotify_connections` (migration 037): one row per user, own-row RLS, the assistant may not write it, so a GM stays connected across browsers and reloads. Connecting happens on `/settings` (SettingsModule), which handles the OAuth callback at `/settings/spotify`. **Keep `/settings/spotify` free in the router: it is the redirect URI registered with Spotify** (`${origin}/settings/spotify`, so every host in use, e.g. `http://127.0.0.1:4200` for local login, must be registered in the Spotify app; Spotify refuses `localhost`).
- Single-campaign assumption: one Spotify client ID per tenant, set in the environment. For multi-campaign support it would move to per-campaign configuration (the table and the connection are already per user).

### Calendar
In-game dates are integer day numbers on one shared day line; a calendar (a JSON `CalendarDefinition`) only names those day numbers (months, week, leap rules, era). The engine lives in `libs/fantasy-calendar/` and is framework-free: no Angular, RxJS, Supabase, Node or DOM imports, relative imports with `.js` extensions so it also compiles under the MCP server's `NodeNext` + `strict`. The app imports it as `@the-eighth/fantasy-calendar` (only `index.ts` is public). `fromDay`/`toDay` jump whole leap cycles, so far-past dates cost nothing. Specs under `libs/` run with `ng test` (`angular.json` includes `../libs/**/*.spec.ts`); the Gregorian fixture in `libs/fantasy-calendar/testing/` is for specs only.

### Enemy library (#82)
GM-only stat blocks for combat prep; design in `docs/superpowers/specs/2026-12-03-enemy-library-design.md`. The fields of a stat block come from `rules_config.enemy_schema` (the first config the app reads from that table, through the core `EnemySchemaService` so people can show `combat_stats` without the enemy library; the rest still comes from `rules.json`). Null means the game system has none yet (tde5). Validation (`validateStats`: no field is required, only given values are checked, with field-level errors; unknown keys kept), dice parsing and the variant merge (`mergeStats`: scalars replace, `null` removes, repeatable groups merge by item `id` with `_remove`, lists replace whole) live in `libs/stat-blocks/` (`@the-eighth/stat-blocks`), which has the same framework-free rules as the calendar lib and is copied into the MCP server by `npm run sync-calendar`. Variants are one level deep (trigger) and a base with variants cannot be deleted (FK `RESTRICT`). The app (`EnemiesModule`, `/enemies`) generates its forms from the schema (`shared/utils/stat-form.ts`): `EditEnemyComponent` creates enemies and variants, an existing one is edited section by section on its page (`enemy-sections.ts`, `EnemySectionComponent`, one open at a time, because each save writes the whole stat block); a variant is edited as its resolved values and stored as `overridesFrom(base, edited)`. What a variant changes carries a gold dot with the base value as tooltip. Deleting a base asks whether to delete its variants or flatten them; `delete_enemy()` does both in one transaction and changes nothing if the base has a variant the dialog did not list. "NPC daraus erstellen" splits the resolved stat block with `splitForPerson()` (number fields with an attribute code → `person_attributes`, linked feats → `person_feats`, optionally Markdown → info boxes, the rest → `people.combat_stats`; entries of `tags` fields with `categories` (Talente → skills, Vor-/Nachteile → advantages, then disadvantages) and name-only feats are matched to rules by name in the database, "Schwimmen 6" as skill Schwimmen with value 6, and what matches nothing stays in `combat_stats`) and writes it in one transaction with `create_person_with_stats()`; the person's "Kampf" tab shows `combat_stats` with the shared `<app-stat-block>`. Enemy mentions show players the stored label (RLS hides the table). A GM reveals a base type through its access indicator (`document_access`, type `enemy`); players then see it under Welt › Gegner as an image card without a page (`RevealedEnemiesComponent`), read from the `revealed_enemies` view (migration 044), which returns id, name, category and cover path only. The view runs with its owner's rights, so its WHERE clause is the access rule: never add a column from `stats` or drop a condition. Variants and drafts are never in it. MCP: `describe_enemy_schema`, `create_enemy` (variants via `parent_id`), `create_person_from_enemy`, and `enemy` in `search_entities` / `get_entity` / `update_draft` (`mcp/src/tools/enemies.ts`, same validator). Migration 024 initializes the DSA 4 schema when the `the-eighth` tenant is seeded and repairs existing rows with a missing schema. Future field migrations should update both the seed function and existing rows. The MCP integration suite uses the normal tenant insert.

### Realtime
`RealtimeService.watch(table, queryFn, cacheKey, triggerTables)` re-runs the query when the watched table changes (a view such as `entity_display_images` has no events of its own; only its trigger tables fire). A trigger table can carry a `when` predicate to skip changes that don't matter, and a fifth `accessTypes` argument adds `document_access` entity types that re-run it. **`triggerTables` matters for junction tables**: a write to `person_skills` changes no `people` row, so without listing it there the UI only updates after a reload. `watchOne()` caches per row and select the same way. Every channel gets a unique name (`channelName()`): realtime-js hands back an existing channel for a name it already holds and throws when a listener is added to a joined one, so sharing is the cache's job, and a cache entry is dropped once nobody watches it. When a watch's parameters change (a bigger page), use `switchMap`, not `mergeMap`, so the old watch closes. Give a watch that many components open (one per list row) a fixed `cacheKey`: without one, each call opens its own channel, and past the server's channel limit per connection (about 100) the rest of the socket, access broadcasts included, stops receiving. A table must also be a member of the `supabase_realtime` publication for any event to fire — see `supabase/migrations/004_person_capability_realtime.sql`.

### Access Control
- **Enforced by RLS in the database**, not by client-side query filters
- **`document_access` table** for explicit per-document sharing (not owners, not GMs)
- **Owners** (`owner_id`) and **GMs** (`is_gm()`, via `user_roles`) are handled inside the policies
- **Do not** add access filters in queries — RLS already scopes results. A query that returns too much is a policy bug, not a client bug.
- All 45 tables have RLS enabled; policies live in `supabase/migrations/002_rls_policies.sql` and later migrations (`010_scenes.sql` for scenes)

### Database Schema
`supabase/migrations/` holds the schema, applied in filename order by `scripts/run-migrations.sh --schema`. There is no migration-tracking table on the production path — the files are a build script, so they are applied once to a fresh database.

- `001_initial_schema.sql` — enums, tables, indexes, replica identity, realtime publication
- `002_rls_policies.sql` — helper functions (`is_gm()`, `is_entity_owner()`) and every policy
- `003_storage_buckets.sql` — bucket and storage.objects policies
- `004_…` onward — incremental changes (`012` mentions, `013` drafts, the assistant role, and MCP OAuth state, `014` combat map, `015` `assistant_schema()` and table comments for Claude's `describe`, `016` the values in use split out into `assistant_column_values()`, `017` `save_project()`, which writes a project and its milestones and requirements in one transaction, `018` in-game dates as a BIGINT day number plus a precision, the old text kept in `*_legacy` columns until `scripts/convert-dates.ts` converts it, `019` the enemy library: `rules_config.enemy_schema`, `enemies`, `people.combat_stats`, `enemy` as a mention and draft type, `020` `create_person_with_stats()` for "NPC from enemy", and the assistant may write attributes and feats of its own draft people, `021` the revised DSA 4 enemy fields (base attributes, Vor-/Nachteile, Talente, Ausrüstung; no GW, Verwundbarkeiten, Resistenzen), `022` `people.combat_stats` as a mention source, and no published variant of a draft base (discarding a draft base discards its draft variants), `023` `delete_enemy()`, which deletes or flattens a base's variants and the base in one transaction, `024` the DSA 4 enemy schema seeded with the `the-eighth` tenant, `025` `delete_enemy()` refuses to flatten when the stats changed meanwhile, `026` a storage bucket per tenant and enemy image policies scoped to them, `027` NPCs keep a feat whose rule was deleted by its name, `028` Talente and Vor-/Nachteile matched to rules by name when creating an NPC, and the assistant may write skills, advantages, disadvantages, spells, cantrips and liturgies of its own draft people, `029` enemies in combat: `combatants.enemy_id` and `stats`, `rules_config.health_thresholds`, and `add_enemy_combatants()`, which adds numbered instances of an enemy with attributes and tokens in one transaction, `030` a person combatant keeps a copy of its lep/aup/asp/kep in `combatant_attributes`, kept in step by triggers and backfilled for existing combatants by `backfill_person_pool_copies()`, so players can see an NPC's health state, `031` combat rolls: `rolls.combatant_id`, `confirmation`, `hit_location`, `target_combatant_id`, `damage_status`, `damage_applied`, the roll types attack and parry, and `rules_config.combat_roll_rules` guarded by a CHECK through `combat_roll_rule_valid()`, `032` `apply_damage(p_roll_id, p_damage)`, GM-only, which lowers the target's LE and marks the damage request applied, `033` collaborative rules: every signed-in user may add and edit any rule, seeded ones included; deleting through the table stays GM-only (see `045`), `034` images: `images`, `image_links`, `image_map_settings`, `combat_maps.image_id`, the `entity_display_images` view, `set_entity_access()`, `copy_entity_access_to_image()`, `set_display_image()`, `image_usages()`, `image_displayed_elsewhere()`, and `migrate_legacy_images()`, which moves every existing image, scene and combat map onto them and copies the entities' access rows onto their display images, `035` `search_images()` for the gallery, `036` `combat_sessions.place_id`, the fight's optional place for the map picker, `037` `spotify_connections`: a user's Spotify refresh token, readable and writable only by that user, never by the assistant, `038` `change_entities_access(type, ids, grant, revoke)`: grants and revokes on several items in one transaction through `set_entity_access()`, revoke wins, `039` `pinned_rules`: rules a user pinned on a character, own rows only, on characters the user can see, never the assistant, `040` `users.view_stats`, `041` combat turns: `combat_sessions.round`, `active_combatant_id` and `turn_history`, `combatants.has_acted`, `next_turn()`, `previous_turn()` and `restart_turns()`, `042` `users.text_size`, `043` a trigger that lets players set `combatants.initiative` only on their own characters, and `person_id` not at all, `044` the `revealed_enemies` view, and deleting an enemy removes its `document_access` rows, `045` `rule_usage()` and `delete_rule()`: every member may delete a rule that no person, library enemy or combatant has; only GMs learn how many have it, `046` `person_pins`: people a user pinned to their Übersicht, own rows only, for people they can read, never the assistant)

Junction tables replace Firestore's `Record<id, value>` maps (`person_skills`, `project_milestones`, …). Query them with PostgREST embedding: `query.select('*, person_skills(rule_id, value)')`.

### Routing
- **All routes lazy-loaded** except `auth`
- **Protected by `AuthGuardService`** (canLoad)
- **Default redirect**: `/` → `/overview`

### Session flow and Suche (#112)

Design in `docs/superpowers/specs/2026-12-28-redesign-session-flow-design.md`.

- **Suche** is the panel tool `'search'` (Ctrl/Cmd+K, `LookupPanelComponent` in CoreModule), for everyone. `LookupService` holds its state: `open(ref)` starts a new trail from the page, `open(ref, { extend: true })` continues it from inside the panel. Matching is pure code in `core/services/lookup-search.ts` over `MentionService.getTargets()` plus the rules. Rows are RLS-scoped, but a person's name and title are not hidden by RLS: anything new that is searched or shown must go through `visibleName` / `canSee`.
- A plain click on a mention in a rendered text opens the panel on every page; Ctrl/Cmd/middle click follows the link, and so does any click in the lightbox. For links elsewhere use `a[entityLink]` (`EntityLinkDirective`), which decides the same way and extends the trail inside `app-lookup-panel`.
- `ui-entity-view` is the one reading view for person, place, quest, note and enemy: `editable` in the flow, read-only in the panel. It imports SharedModule, so import it directly and never export it from SharedModule.
- The flow page loads the info entries of all its items through one `DataService.getInfosOf(ids)` watch and hands them to the views (`infos`; null = still loading), because one channel per item would near the server's channel limit. Don't give an item its own watch.
- Open items are remembered per flow in localStorage (`flow-open:<flowId>`). An item with an open editor cannot be collapsed, removed or filtered out, and stays until the edit ends when it is removed elsewhere (`keepEdited()`).
- "In den Ablauf" (GM) adds through `FlowTargetService`: the flow on screen, else the running session, else the next one (`flow/flow-choice.ts`). Adds are queued, and the position and duplicates are checked in the database, because the watched flows lag behind an insert. Single-campaign assumption: running and next session are looked up across all flows; multi-campaign support must scope them.
- The sessions list counts only items the viewer can see, so players do not learn how much is hidden.

### Places, quests and images (#118)

Design in `docs/superpowers/specs/2026-12-29-redesign-places-quests-images-design.md`.

- `/places` and `/quests` are `ui-tree` lists built by `placeNodes()` / `questNodes()` with `buildTree()` (`shared/ui/tree/tree-node.ts`): any depth, an item whose parent the viewer cannot see stands at the top, parents in a circle do not hang it. The filter uses the list query language on name and `search` texts and shows hits with their path. Both pages share the mixins in `src/scss/_entity-page.scss`.
- GMs get `ui-access` on every row (`TreeNode.access`, set by `placeNodes()` / `questNodes()`). `AccessStateService` reads the access of all indicators that ask at the same moment in one query per entity type.
- **Players get no ticks, progress or counts of quests**, because a number would give hidden quests away: `questNodes(quests, isGM)` and the quest page leave them out. Anything new that counts quests must do the same. Done quests are only faded, and hidden in the list until "Erledigte zeigen".
- Only GMs mark a quest done, through `QuestsService.setCompleted()`; the edit form never sends `completed`. This is the UI only: RLS still lets an owner write it.
- "Personen hier" goes through `canSee(…, 'viewLocation')` and `visibleName`, since RLS hides neither. `TagTargetService` cuts person names the same way.
- "Beteiligt" on a quest is what its description and visible entries mention; nothing is stored for it.
- Title images are picked in the panel (`ui-image-picker`), which also removes them.

### Notes, inventory, projects, achievements, rules and drafts (#119)

Design in `docs/superpowers/specs/2026-12-30-redesign-tools-design.md`.

- The six pages share the `tool-*` mixins in `src/scss/_entity-page.scss` and `ui-filter-chips`. New things are created in the panel, existing ones edited in place by the same form component (`EditNoteComponent`, `EditItemComponent`, `EditProjectComponent`, `EditAchievementComponent`).
- A card being edited is held in `EditedItems` (`shared/utils/`): the list shows it as it was when the edit began, whatever the filter, a realtime change or a deletion does. Any new list with in-place editing should use it.
- `linkedItem()` handles `?note=<id>` and `?achievement=<id>`: marks the card (found by `data-id`), scrolls to it and clears the filter without storing that.
- Inventory carriers are free text (`inventory/carriers.ts`); the − / + buttons (not on phones) queue their saves in `InventoryRowComponent`.
- `ProjectService.addPoints()` adds to one requirement's stored points and tries again when someone else was faster; the project form keeps points it did not change as they are stored (`getPoints()`); `store()` replaces all milestones and requirements. A project is finished when every requirement has its points (`projects/progress.ts`).
- `NotesService.getNotesWithImages()` is one watch for all notes; only those cards mount `ui-image-widget`.
- Rules open in the panel through `LookupService`, `/rules?rule=<id>` included.
- "Probe" on a requirement (#120) rolls through `CheckRollService.rollSkill(…, difficulty)` for the character of `HeldService` (`people/services/held.service.ts`: `picked` by the user, or `shown` in the Held panel; use it wherever a roll needs "my character"). A success adds the TaP*, a Patzer resets the project (`ProjectService.resetPoints()`).
- The rule form (#121, design in `docs/superpowers/specs/2026-12-31-redesign-probe-rule-form-design.md`) takes attributes and Steigerung from selects and categories from `ui-token-field`, which suggests the values in use. Spells and cantrips hold several Merkmale separated by commas, the other types one category. Rules are deleted through `RulesService.delete()`, never `DataService.delete()`: `person_*` rows cascade with their rule.
- Single-campaign assumption: the lists and the carrier matching cover everything the viewer can see; multi-campaign support must scope them.

### Übersicht, pins and settings (#122, #123)

Design in `docs/superpowers/specs/2026-12-31-redesign-overview-settings-design.md`.

- `overviewCharacters()` (`overview/characters.ts`) picks the characters, sorted by name: a player's own living PCs; for a GM also those of every other user but the assistant, labelled with the owner's name (the GM's own as own, full card). Parts that depend on the role wait for `user.isGM !== undefined`, because `AuthService.user$` first emits without roles.
- `overviewSessions()` (`overview/sessions.ts`) picks the Sessions block: the newest session before today for everyone, for GMs the next one (`nextFlow()`) above it; items only if they are in `MentionService.getTargets()` (a shared session's item rows are all readable, their entities are not), person names through `visibleName`. Neither the sessions nor "Offene Abenteuer" gets two columns: the quest tree is always `[columns]="1"`.
- `overviewLayout()` (`overview/layout.ts`) places the Übersicht's blocks on one grid (areas, columns and rows as CSS variables, used from 52rem; below, one column in source order). Pins follow the sessions. Players: half columns, sessions and pins beside their characters, the quests beside the notes. GMs: the group full width, then sessions and pins beside the quests. A block spanning a stack takes its extra height in the stack's last row (`1fr`), so the stack has no gap. A missing block lets its neighbour take the row; until the role is known every block stands in one column. The area names live in `layout.ts` and the component SCSS; keep them in step.
- "Offene Abenteuer" passes `isGM = false` to `questNodes()` for everyone, so it never carries ticks or counts; its third argument `access` gives GMs the access indicator anyway. `ui-tree [expanded]="true"` opens every level, `[typeEnd]="true"` right-aligns the quest type.
- Pins go through `PersonPinsService` (migration 046); the pin button is on the person page for everyone. A pinned person the viewer can no longer see is hidden, and is back once shared again.
- `NoteCardModule` holds the note card and its form for `/notes` and the Übersicht; never import `NotesModule` elsewhere, it brings its routes.
- The timeline and its form live in the overview module; events are edited in `ui-timeline`'s `#editor` template. The timeline is loaded whole, without paging.
- `EditCampaignComponent` saves only the fields that were edited. The campaign's name is edited in the settings.
- `AccountService.changePassword()` signs in with the current password before it sets the new one. The member table is read-only: RLS lets users update only their own row, and creating members needs a server-side function (multi-campaign plan).
- `/people/<id>?tab=Werte|Kampf` opens that tab.
- Single-campaign assumption: one campaign with one timeline, and every user is a member; multi-campaign support must scope the characters, the member table and `person_pins` by campaign.

### People and Held (#111)

The rule info button in Werte and Held opens `RuleCardComponent` in the shell panel. Held stays mounted while a rule or its editor is open. `/rules?rule=<rule-id>` opens the same card in the panel over the list, without character context. The Bei list and its count use `canSee(user, person, 'viewStats')`. Use `attributeCheck` and `.te-attribute-check` for all three-attribute listings.

The person page and Held share `StatsComponent` for energies, values and attacks. `people/person-access.ts` gates stats on ownership, GM or `viewStats` for a person already visible to the viewer. Viewing grants no editing rights. Held follows `auth.user$` and groups owned and shared choices. A tab opened once stays in the page, hidden, so an open form keeps its input. The Bilder tab uses `EntityImagesService.watchAll` to load all tagged images; `failed` marks a failed search. Combat bases in `people/combat-values.ts` are DSA 4 fallbacks only. Stored attributes take precedence; for initiative the dice expression in `combat_stats.ini` (an NPC made from an enemy) comes next. AT and PA offer the confirmation roll `combat_roll_rules` asks for. The initiative roll is stored as a `dice` roll named "Initiative" and updates an existing fighter in the single running fight. Multiple campaigns would require scoping the viewer flags and fight lookup by campaign.

### Component Patterns
- **Dashboard Pattern**: most features use the shared `DashboardComponent` as a layout wrapper
- **App shell** (`core/components/app-shell/`): one template for every screen size, rearranged by its SCSS — rail · main · tool strip on desktop, with the panel over the main pane until it docks at 1400 px; top bar with the tools and side sheets on tablets; top bar, tabs (Übersicht, Kampf, Personen, Held, Mehr) and bottom sheets on phones. Logged-out visitors and `/auth*` get no frame. Old pages get a title line (`setPageLabel`; hidden on `/overview`, `/settings`, `/flow`, `/combat`, `/enemies`, `/places`, `/quests`, `/gallery`, `/notes`, `/inventory`, `/projects`, `/achievements`, `/rules`, `/drafts` and the person page) at the top of the main pane until they bring their own header. The main pane is its own stacking context, so page overlays stay under the shell's sheets; a full-screen overlay that must cover the shell too (e.g. the lightbox) uses `hostDirectives: [BodyLayerDirective]` (moves its host to `<body>`), and the panel rises above it while it shows a form. The shell, the panel and `AppComponent` stay `ChangeDetectionStrategy.Eager`: an OnPush ancestor would stop change detection for the old pages inside
- **Popover-based editing** (old pages): edit forms opened via `PopoverService.showPopover(title, component, props)` render in the right panel (a sheet on tablets and phones); the form emits `dismissPopover` to close it. Redesigned pages edit in place instead (a pencil per section turns it into fields); the right panel is for lookups and tools, not editing
- **Shared Components** (`src/app/shared/components/`): EditImage, DeleteImage, EditInfo, EditAttribute, EditAccess, EditTags, Avatar, Bar, InfoBox, ProgressBar, ContextMenu, TopBarFilter, Container, RichTextEditor, Markdown, Backlinks, TagPicker, UploadImages, ImageStrip (old pages; each goes when its last page is converted)
- **Redesign components** (`src/app/shared/ui/<name>/`, standalone, OnPush, signal inputs, selector `ui-<name>`, class `Ui<Name>Component`, exported by SharedModule): `ui-avatar`, `ui-access`, `ui-page-header`, `ui-tree` (+ `sortTree`/`filterTree` in `tree-node.ts`), `ui-timeline`, `ui-image-grid`, `ui-image-widget` (3a); `ui-filter-chips` ("Alle" and one chip with a count per group); `ui-token-field` (a form control: tags with suggestions, near-duplicates flagged, new values only through "anlegen"); `ui-info-widget` and `ui-info-add` (entries edited in place, one at a time, saved through `DataService.storeInfo`), `ui-access-popover` (access for several items: `AccessStateService.watchMany` / `changeMany` → `change_entities_access()`, migration 038), `ui-image-picker` (a PopoverChild for portrait, banner or title image, through `set_display_image()`), `ui-energy-bar` and `ui-energy-strip` (report changes; the page saves through `PeopleService` or `CombatService`; quick entry parsed by `parseQuickEntry()`) (3b). `ui-value-button`, `ui-stepper`, `ui-rule-row` (check, combat technique or plain row), `ui-roll-modifier` and `ui-last-roll` (the Held panel's modifier and last roll), `ui-values` (a character's attributes and rules, pinned ones first, filterable) (3c): value rolls go through `CheckRollService` (`shared/services/`: one shared modifier for the next roll; results as a toast). **The roll modifier means +N easier, in both editions** (house rule, against DSA 4 RAW): `DiceRollerService.attributeCheck` / `skillCheck` (and the old `rollAttributeCheck` / `rollSkillCheck`) take it that way, store the old per-check sign in `rolls.modifier`, and decide success, Meisterlich and Patzer; the roll history shows modifiers in the house rule, pins through `PinnedRulesService` (migration 039). `ui-image-widget` shows up to 12 of an entity's images and opens the lightbox over the page with all of them. Presentational except `ui-access`, `ui-image-widget`, `ui-values`, `ui-roll-modifier` and `ui-last-roll`; the first two load through `AccessStateService` and `EntityImagesService` (`shared/services/`), shared with the old access indicator and image strip. Each has a sample on `/dev/ui` (with a 16/18 px text size switch). The Spotify chip is rendered by the Markdown renderer in the design's markup; its icons are CSS masks in `src/scss/ui/_spotify.scss`, because the sanitizer allows no SVG. `MarkdownComponent` and `RichTextEditorComponent` are standalone, so standalone components can use them

### Dependency Injection
All services use `providedIn: 'root'`.

## Important Patterns

### When Creating New Features
1. Follow the existing module structure: `components/`, `models/`, `services/`, routing module, feature module
2. Use `DataService` for plain CRUD; go through `ApiService.from()` for junction tables and anything needing joins
3. Lazy-load via routing, protect with `AuthGuardService`
4. Emit state changes via BehaviorSubjects

### When Adding Tables or Policies
- Add a new numbered migration; never edit an applied one
- Enable RLS on every new table — an un-policied table is invisible to clients, and a table with RLS off is readable by everyone
- Decide what the `assistant` role (Claude) may do with it; by default it can do nothing (see *Claude (MCP server)*). If Claude may read it, add a `COMMENT ON TABLE` (and on non-obvious columns): `assistant_schema()` hands those to Claude as the table's meaning
- Add a test under `supabase/tests/` and run `bash supabase/tests/run.sh`
- If the app should react to changes, add the table to the `supabase_realtime` publication *and* to the relevant `triggerTables`

### When Working with Supabase
- `.then()` on a query builder returns a `PromiseLike`, not a `Promise` — use `async`/`await`
- `api.from()` may need an `as any` cast when the generated types lag the schema
- `.select().single()` then needs `as { data: any; error: any }`
- Check `{ data, error }` on every call; there are no thrown rejections

### Naming Mismatches to Watch
- DB columns are snake_case, TypeScript is camelCase — mapped in each service's transform/store methods
- `CombatState` has `.name`; the DB column is `state`
- The `liturgy` rule type maps to the `person_liturgies` table, but the `Person` field is `liturgys`

### Styling
The UI is being redesigned (see the top of this file). **Read `.claude/skills/UX-DESIGN-GUIDE.md` before any UI work**; it summarises the design and points to the full reference in `docs/design/`:

- `docs/design/README.md`: the design system (principles, colour, type, campaign themes, panes and ornament, the pattern of every screen)
- `docs/design/components/<Name>/`: one README and `preview.html` per component; `components/bundle.css` is reference CSS, never imported
- `docs/design/tokens.json` / `tokens.css`: the tokens per theme (the design calls the `the-eighth` theme `das-achte`); `assets/Ornaments/`: `corner.svg`, `crest.svg`
- The boards (one per screen) are the canvas "the-eighth — UI directions" on claude.ai. Their PNG exports (~400 MB) are gitignored; a local copy may sit in `docs/design/boards/`, named after the board titles

The redesign in short: laptop and tablet first plus a phone layout (breakpoints in em: phone below 700 px, tablet from 700 px, desktop navigation from 1100 px, docked panel from 1400 px); every colour, space and size from a token; type and spacing in rem on a user-set root size (16 or 18 px); a theme per campaign changes only background, accent, glass edge and ornaments; glass panes with ornament, nothing ornamented inside them; buttons and fields as the `te-*` classes (`te-btn`, `te-icon`, `te-value`, `te-chip`, `te-input`, `te-check`, …); edit in place; no emoji.

**No Tailwind, Bootstrap or any other CSS framework or utility-class library**, not even for a prototype: styling is our own SCSS with semantic classes on the tokens. Ask before reaching for one.

Where the new styles live (`src/scss/`):

- `tokens/`: generated by `npm run tokens` (`scripts/generate-tokens.ts`), never edited by hand. `_shared.scss` holds every token on `:root`; `themes/_<tenant>.scss` overrides only the tokens marked "Theme:" on `body.<tenant>`, and the generator refuses a theme that changes anything else
- `base/`: the void background, `glass-pane` mixin (ornament per theme via `--ornament-*-url`, set in `_ornaments.scss`; SVGs in `src/assets/ornaments/`), type classes `te-title` … `te-label` (prefixed because `.title`, `.page`, `.small`, `.label` are taken), the cursor rule and the `:focus-visible` ring
- `ui/`: the `te-*` buttons, fields, checkbox, switch and token field, plus `tint(<token>, <percent>)` for partial-strength colours (in `_mix.scss`, available wherever `variables.scss` is loaded with `@use "…/variables.scss" as *`, which every file that needs it does itself, partials included; never `@import`, it is deprecated; without that `@use` Sass emits `tint()` as invalid CSS without an error)
- `ui/_select.scss` styles the open list of every select (Chrome and Edge through `appearance: base-select`; other browsers draw their own dark list). Keys pressed in an open list have the `option` as target, not the `select`
- `_breakpoints.scss` (forwarded by `variables.scss`): `@include phone`, `tablet`, `tablet-up`, `tablet-down`, `desktop`, `panel-overlay`, `panel-docked` (em, 700 / 1100 / 1400 px). Use container queries for content that adapts to the available pane width, including the person header and skill and spell columns.
- The root font is the user's text size, 16 or 18 px (`users.text_size`, Einstellungen › Konto): `main.ts` applies the one cached on the device before the first render, `TextSizeService` the one from the user row. The default is 18 px (`--base-default`); old styles were converted from the old 10 px rem to px, so they keep their size. New code uses rem
- Fonts: Inter and Spectral, self-hosted from `@fontsource` (listed in `angular.json` `styles`); no Google Fonts
- `/dev/ui` (development builds only; `dev-routes.prod.ts` replaces the route file in production) shows every control and type style

Until a page is converted it keeps the old styles below. Don't mix old and new classes on one page.

- Component styles use SCSS
- Global: `src/scss/styles.scss`; tenant-specific: `src/scss/{tenant}.scss`
- Tenant body class scopes CSS: `.{tenant} .your-selector`
- **Old pages: every button and input uses the common styles**, never a bare or custom-styled element: buttons get `.btn` (text), `.btn-icon` (icon, `small`/`borderless` variants), `.btn-text` (inline text link) or `.btn-image` (a picture, e.g. a thumbnail) from `styles.scss`, with `.active` for a pressed or selected one and `.disabled` for a `<label class="btn">` around a file input; inputs, selects and textareas sit in a `.form-group` with the `<label for>` after the input (`forms.scss`). Component SCSS only arranges them (flex, gap, width), it does not restyle them

## Testing
- MCP server: `cd mcp && npm test` (OAuth flow), `bash mcp/test/integration.sh` (tools against Postgres + PostgREST)
- Database: `bash supabase/tests/run.sh`
- Jasmine + Karma, Chrome by default
- Coverage: `./coverage/The-Eighth/`
- Tests live beside sources as `*.spec.ts`
- **The suite is green** (2003 passing as of 2026-12-31). Keep it that way — a red suite gets ignored, which is how capability add/delete stayed broken in production.

### Writing specs against Supabase
Use the helpers in `src/app/testing/supabase-test-helpers.ts` rather than hand-rolling mocks. Two failure modes account for most breakage:

- **`NullInjectorError: No provider for InjectionToken SupabaseClient`** — something in the dependency chain injects `ApiService` or `RealtimeService`. Provide a mock for whichever one it is; don't provide the raw client unless testing `RealtimeService` itself. A whole suite dying in `beforeEach` shows up as *every* test failing with zero passing, so check that first.
- **Assertions on `realtime.watch` arguments** — `watch()` takes a fourth `triggerTables` argument. `toHaveBeenCalledWith` is an exact match, so a spec asserting three arguments fails the moment a service starts passing trigger tables.

Fixtures must match the current schema: type-specific rule fields live in `rules.metadata`, not as top-level columns.

## Quality Standards

### Line Endings
`.gitattributes` pins everything to LF. Files under `deploy/` and `scripts/` are bind-mounted into Linux containers, where a CRLF `set -e` fails under dash with `set: Illegal option -`. Never commit CRLF.

### Security & Privacy
- **User ID Exposure**: Do not unnecessarily expose user/owner IDs in file paths, URLs, or other client-visible locations
  - **Bad**: `/storage/users/{userId}/avatar.jpg` — exposes user ID in path
  - **Good**: `/storage/avatars/{randomId}.jpg` — uses a non-identifying random ID
  - **Rationale**: user IDs are internal identifiers; exposing them invites enumeration and unintended disclosure
- **RLS role qualifiers**: a policy with `USING (true)` and no `TO` clause also applies to the `anon` role. Scope directory-style tables to `authenticated` (see `users_select_policy`).
