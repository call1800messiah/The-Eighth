# Redesign 3a: Display Components Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The display building blocks of the redesign (avatar, access indicator, page header, tree list, timeline, image grid, image widget, Spotify chip) as tested components, shown on `/dev/ui`.

**Architecture:** Standalone OnPush components with signal inputs in `src/app/shared/ui/<name>/`, selector prefix `ui-`. Presentational except `ui-access` and `ui-image-widget`, whose loading logic moves out of the old components into `AccessStateService` and `EntityImagesService`, shared by old and new. The Spotify chip is restyled in the shared Markdown renderer.

**Tech Stack:** Angular 22 (signals, standalone), SCSS on the step-1 tokens, Jasmine/Karma.

**Spec:** `docs/superpowers/specs/2026-12-21-redesign-display-components-design.md`

## Global Constraints

- Branch `redesign-3a-display`; PR into `redesign`.
- Every colour from a token or `tint()`; type via `te-*` classes or `--text-*`; spacing via `--space-*` / rem; no CSS framework.
- New components: standalone, `ChangeDetectionStrategy.OnPush`, `input()` / `output()`, folder `src/app/shared/ui/<name>/`, selector `ui-<name>`, each with a spec; exported from `SharedModule` (imports + exports) so NgModule pages can use them.
- No old page changes look, except the Spotify chip. Old access indicator and image strip keep their behaviour and specs.
- Copy in German; icons through `<app-icon>`; every icon-only button has an `aria-label`.
- Before the PR: `npx tsc --noEmit -p tsconfig.app.json`, `ng test --watch=false --browsers=ChromeHeadless`, `ng build`, `ng build --configuration=production`.

## Review Focus

- **An entity with exactly one image** (old strip shows no thumbnail, only the link): `EntityImagesService` must not change that for the strip — test in Task 7.
- **A tree filter matching a deep node**: its whole path shows, opened, siblings hidden — test in Task 4.
- **Images without width/height** in the justified grid: fall back to 1.5, no NaN in `flex` — test in Task 6.
- **Access state "some" with many names**: tooltip lists them all — test in Task 2.
- **Spotify chip for a player**: still no button and no request to Spotify — existing renderer specs plus a test in Task 8.

---

### Task 1: Tokens and icons

**Files:** Modify `docs/design/tokens.json` (two colour tokens), regenerate `src/scss/tokens/`; modify `src/app/shared/icon/icons.ts` (+ spec untouched; it iterates all).

- [ ] Add colour tokens `spotify` (`#8fd18a`, usage "Spotify chips: border, hover, play button; a soft green that never reads as a mention or an action.") and `spotify-ink` (`#a6e0a1`, usage "Icons on Spotify chips."), both plain strings (not themed). `npm run tokens`, `npm run tokens -- --check`, `node --test scripts/generate-tokens.lib.test.ts` pass.
- [ ] Add Lucide 1.94.0 icons (copy SVG children from `lucide-static`, as the header of `icons.ts` says): `lock`, `eye`, `eye-off`, `map`, `music`, `play`, `list-plus`, `chevron-right`, `chevron-down`, `check`, `plus`, `image`.
- [ ] Run the icon spec (every icon renders). Commit "Add Spotify tokens and icons for the display components".

### Task 2: AccessStateService and `ui-access`

**Files:** Create `src/app/shared/services/access-state.service.ts` (+ spec), `src/app/shared/ui/access/access.component.{ts,spec.ts}` (inline template/styles allowed for small components); modify `src/app/shared/components/access-indicator/access-indicator.component.{ts,html}` to use the service.

**Interfaces:** `AccessStateService.watch(item: AccessControlledItem): Observable<AccessState>`, `AccessState = { state: 'none' | 'some' | 'all'; names: string[] }` (names = players with access, assistants excluded, as today). Re-emits on the shared `access-indicators` watch (with `retry({ delay: 5000 })`) and when a form closes (`PopoverService.isPopoverVisible$` true → false). `AccessStateService.edit(item)` opens the existing `EditAccessComponent` exactly as the old indicator does.

- [ ] Failing specs: service computes `none` / `some` / `all` and names from users and access rows (port the old component's cases); `ui-access` renders `lock` + class `ui-access--none` + label "Nur du und die Spielleitung", `users` + `--some` + "Sichtbar für: Ana, Ben" (all names in `title`), `eye` + `--all` + "Für alle sichtbar"; click calls `edit(item)` and stops propagation.
- [ ] Implement; move the logic out of the old component, which subscribes to `watch()` (its spec still passes unchanged or with provider updates only).
- [ ] Styles per bundle.css "Access indicator" (28 px round, tints of `alert`, `accent`, `teal`). Commit.

### Task 3: `ui-avatar` and `ui-page-header`

**Files:** `src/app/shared/ui/avatar/…`, `src/app/shared/ui/page-header/…`

**Interfaces:** see spec items 1 and 3. Page header projects `[actions]` and `[facts]`; `facts` input renders `<dl class="ui-facts">`.

- [ ] Failing specs: avatar shows the image with `alt=""` and `title`/`aria-label` = name, or initials "KA" for "Katun Aranor" / "K" for "Katun"; `size="lg"` adds the large class. Header with image: hero `img`, crumbs as links in order with separators, title in `h1`, kind pill with variant class, projected actions; without image: no hero, same crumbs/title; facts input renders `dt`/`dd` pairs.
- [ ] Implement per bundle.css "Small round avatar" and "Entity page header" (hero background without image: `surface` with a `bg-light` radial). Commit.

### Task 4: `ui-tree`

**Files:** `src/app/shared/ui/tree/tree.component.{ts,html,scss,spec.ts}`, `src/app/shared/ui/tree/tree-node.ts` (`TreeNode` type + pure helpers `sortTree`, `filterTree`).

- [ ] Failing specs (helpers): `sortTree` orders every level with `localeCompare('de')` ("Ägypten" between "Aachen" and "Bremen"); `filterTree(nodes, 'hafen')` keeps "Myranor › Küste › Hafen von Nequaria" with its path and drops non-matching siblings, case- and accent-insensitive.
- [ ] Failing specs (component): top level open, deeper closed; chevron toggles; "Alle aufklappen" / "Alle zuklappen"; a filter opens the path; `checks` shows a tick per row (`role="checkbox"`, `aria-checked` = done) emitting `toggleDone`; done rows get `ui-tree__row--done`; `currentId` row gets `--current`; progress renders only when given ("3 von 4"); leaf rows keep the chevron space.
- [ ] Implement per bundle.css "Tree list"; two columns from `tablet-up`, one on `phone`. Commit.

### Task 5: `ui-timeline`

**Files:** `src/app/shared/ui/timeline/…`

- [ ] Failing spec: renders every entry in the given order, date in `<time>`, text through `<app-markdown>` (NO_ERRORS_SCHEMA: assert the `text` binding).
- [ ] Implement per bundle.css "Timeline" (date column `12rem`, one column on phones). Commit.

### Task 6: `ui-image-grid`

**Files:** `src/app/shared/ui/image-grid/…`

- [ ] Failing specs: tile `flex` is `1.5 1 calc(1.5 * 200px)` for a 300×200 image and for one without size; caption text from `altText || caption plain text || kind label` (reuse the label logic of the old strip — move it to `shared/utils/image-label.ts` if not shared yet); `selectable` turns tiles into `aria-pressed` toggles emitting `toggle`, otherwise `open`; `showHidden` marks an image with `shared === false` (crossed eye, `aria-label="Für Spieler verborgen"`); `roleOf` pill.
- [ ] Implement per bundle.css "Images" (tiles are `<button type="button">`, thumbnail as background). Commit.

### Task 7: EntityImagesService and `ui-image-widget`

**Files:** Create `src/app/shared/services/entity-images.service.ts` (+ spec), `src/app/shared/ui/image-widget/…`; modify `src/app/shared/components/image-strip/image-strip.component.ts` to use the service.

**Interfaces:** `EntityImagesService.watch(type: ImageEntityType, id: string): Observable<{ images: GalleryImage[]; more: boolean }>` (12, display first, refresh on `GalleryService.changes()`, exactly the old strip's query); `galleryParams(type, id)` and `add(type, id)` (upload form pre-tagged, kind per the old `KIND_FOR`).
- `ui-image-widget` inputs `entityType`, `entityId`, `layout: 'grid' | 'strip' = 'grid'`, `canAdd = false`.

- [ ] Failing specs: service query and `more` as the old strip; widget grid shows head "Bilder", link text "Alle in der Galerie" when `more` else "In der Galerie", + only when `canAdd`, up to 12 thumbnails linking to the gallery with `open=<id>`; empty and `!canAdd` renders nothing; empty and `canAdd` renders only the head with "Bild hinzufügen"; strip layout shows only thumbnails and nothing when empty. Old strip spec still green (one image: link only).
- [ ] Implement per bundle.css "Image widget". Commit.

### Task 8: Spotify chip

**Files:** Modify `src/app/shared/markdown/markdown-renderer.ts` (+ spec), `src/app/shared/markdown/editor-extensions.ts` (+ spec) for the atom classes, `src/app/shared/components/markdown/markdown.component.scss` (remove old chip styles), create `src/scss/ui/_spotify.scss` (import in `styles.scss`).

- [ ] Failing specs: connected GM, track → `span.te-spq` containing `button.te-sp[data-spotify-action="play"]` (play icon, label) and `button.te-spq__next[data-spotify-action="queue"][aria-label="Als Nächstes"]`; album/playlist → `button.te-sp` with `span.te-sp__kind` ("Album" / "Playlist"), no queue; label "Titel – Künstler" splits into title and `span.te-sp__by` at " – "; player → `span.te-splabel` with note icon, no button; existing `data-spotify-kind`/`-id` kept. Editor atom → `te-spatom` (+ `--selected` when selected).
- [ ] Implement (inline SVG strings from `ICONS` for play / music / list-plus); the click handling (`data-spotify-action`) is unchanged; busy state `aria-busy="true"` while starting (existing busy flag, if any; else leave to the service). Styles per bundle.css "Spotify chip" on `spotify` / `spotify-ink` tokens. Commit.

### Task 9: `/dev/ui`, docs, checks

**Files:** Modify `src/app/dev/ui-preview/ui-preview.component.{ts,html,scss,spec.ts}`, `CLAUDE.md`, `.claude/skills/UX-DESIGN-GUIDE.md`.

- [ ] Preview: a section per component with sample data (a three-level place tree incl. umlauts, a quest tree with done rows and progress, a timeline of three entries, six grid images of mixed ratios using `assets/`-free placeholder data URLs or plain coloured tiles, access in all three states via a stub item; the image widget needs data — show it with a stubbed `EntityImagesService` provided at the preview component level). A switch "Textgröße 16 / 18" sets `document.documentElement.style.fontSize` for the preview and resets it on destroy. Spec: each section's component renders.
- [ ] Docs: CLAUDE.md Shared Components gains the `ui-` components and the two services; UX guide notes `shared/ui/` and the `ui-` prefix.
- [ ] All checks from Global Constraints; browser check of `/dev/ui` at 1440 / 900 / 390 px and 16 / 18 px against the previews in `docs/design/components/*/preview.html`. Commit; push; PR link `compare/redesign...redesign-3a-display`.
