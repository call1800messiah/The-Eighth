# Redesign 3a: Display components — design

Issue #110 (part 1 of 3), milestone "UI redesign", branch `redesign`. Builds on steps 1 and 2 (tokens, `te-*` controls, shell, `<app-icon>`).

## Intent

Step 3 builds the shared building blocks once, before the pages, so the page steps (4–9) only assemble them and stay consistent. It is split into three PRs: **3a display components** (this document), 3b editing components (InfoWidget, AccessPopover, ImagePicker, EnergyBar), 3c values (value button, stepper, RuleRow, the values component, pinned talents in a new table).

## Goals

- `ui-avatar`, `ui-access` (AccessIndicator), `ui-page-header`, `ui-tree` (TreeList), `ui-timeline`, `ui-image-grid`, `ui-image-widget`, and the Spotify chip restyled.
- Each matches its preview in `docs/design/components/<Name>/` at 16 and 18 px root size and at phone width; each has a spec.
- `/dev/ui` shows every component with sample data and a 16 / 18 px switch.

## Non-goals

- Using them on pages (steps 4–9). No old page changes, except the Spotify chip (below).
- Deleting old components (each goes when its last page is converted).
- Opening the lightbox over a page from the ImageWidget (needs the lightbox outside the gallery; step 7). Thumbnails link to the gallery as the old strip does.
- The gallery's selection bar (`te-bulk`) and AccessPopover: 3b / step 7. The grid supports selection; the bar is not part of it.

## Anti-goals

- Copying logic from an old component into a new one: shared logic moves into a service both use.
- Colours outside the tokens; any CSS framework.
- A new component that silently changes an old page.

## Approaches

- **New components beside the old ones vs. restyling the old ones in place.** Restyling would change old pages piecemeal (old and new mixed on one page, against the guide) and the old inputs (`person: Person`, `timelineId`) do not fit the new uses. **Chosen: new components** (`shared/ui/`, standalone, `ui-` prefix), as the issue says; old ones stay until their last page is converted.
- **Presentational vs. self-loading.** Most new components take their data as inputs (testable, reusable, the page's service loads). The two whose job is tied to one entity load themselves, as their old counterparts do: `ui-access` (access state of one item) and `ui-image-widget` (images of one entity). Their loading logic is shared with the old components through services.
- **Spotify chip:** the Markdown renderer is shared by every page, so the chip cannot exist in two looks. **Chosen: restyle in place**; it is the one visible change to old pages in this PR.

## Design

Folder `src/app/shared/ui/<name>/`, standalone components, `ChangeDetectionStrategy.OnPush`, signal inputs/outputs, exported for use from NgModules. Styles on tokens, `tint()`, `te-*` type classes; reference CSS in `docs/design/components/bundle.css` (sections named below), literal colours replaced by tokens or tints.

1. **`ui-avatar`** — inputs `name: string`, `imageUrl?: string | null`, `size: 'sm' | 'lg' = 'sm'` (30 / 52 px). Image with `ornament` ring, or the initials (first letters of the first two words) on `teal-deep`. `title` and `aria-label` = name. (bundle.css "Small round avatar")
2. **`ui-access`** — input `item: AccessControlledItem` (as the old indicator). Logic moves from `AccessIndicatorComponent` into `AccessStateService.watch(item): Observable<AccessState>` with `AccessState = { state: 'none' | 'some' | 'all'; names: string[] }` (users, the shared `access-indicators` realtime watch with retry, refetch when a form closes); the old component switches to it unchanged in behaviour. The new one: 28 px round button, lock / users / eye icon on `alert-tint` / accent tint / teal tint, `aria-label` and `title` naming the state ("Nur du und die Spielleitung", "Sichtbar für: Ana, Ben", "Für alle sichtbar"); click opens the existing edit-access form (as the old one). Icons `lock`, `eye` added to `<app-icon>`. (bundle.css "Access indicator")
3. **`ui-page-header`** — inputs `title`, `imageUrl?`, `crumbs: { label: string; link: string }[]`, `kind?: { label: string; variant: 'place' | 'quest' }`; content slots `[actions]` (right of the name: access, edit, menu) and `[facts]` (one line below, `te-facts` `<dl>`), plus a `facts` input `{ label, value }[]` for the common case. With an image: 220 px hero, crumbs and name on the dark fade. Without: crumbs, then the name row, no hero. (bundle.css "Entity page header")
4. **`ui-tree`** — input `nodes: TreeNode[]`, `TreeNode = { id; name; link; type?; thumbUrl?; icon?: IconName; meta?: string; progress?: { done: number; total: number }; done?: boolean; children: TreeNode[] }`; inputs `currentId?`, `checks = false` (GM ticks), `filter = ''`; output `toggleDone: TreeNode`. Sorted alphabetically at every level (`localeCompare('de')`); top-level blocks in two columns from tablet width, one on phones; chevrons open and close, "Alle aufklappen" / "Alle zuklappen" above; with a filter, only hits and their path, opened. Done rows at 55 % opacity, nothing else changes. Progress and meta only when the page passes them (players get none). (bundle.css "Tree list")
5. **`ui-timeline`** — input `entries: { id: string; date: string; text: string }[]` (date already formatted; text Markdown via `<app-markdown>`), newest first as given, every entry. (bundle.css "Timeline")
6. **`ui-image-grid`** — inputs `images: GalleryImage[]`, `selectable = false`, `selected: ReadonlySet<string>`, `showHidden = false` (GM: crossed eye on an image not shared with anyone), `roleOf?: (image) => string | null` (role pill); outputs `open: GalleryImage`, `toggle: GalleryImage`. Justified layout: tile `flex: r 1 calc(r * 200px)` from `width / height` (1.5 when unknown), max 400 px high, min 80 px wide, filler after the last tile; caption on hover and focus; selection turns tiles into `aria-pressed` toggles with the round mark. Thumbnails `thumbUrl`. (bundle.css "Images")
7. **`ui-image-widget`** — inputs `entityType`, `entityId`, `layout: 'grid' | 'strip' = 'grid'`. Loading as the old strip (display images first, 12, more flag, refresh on `GalleryService.changes()`) moves into `EntityImagesService.watch(type, id)`, used by both. Grid: head "Bilder" with a gallery link ("Alle in der Galerie" when there are more, else "In der Galerie") and +; three columns of 4:3 thumbnails. Strip (notes): small 72×54 thumbnails only when there are images. Empty: nothing, except for those who may add images (as the old strip decides): the head with "Bild hinzufügen". + opens the existing upload form pre-tagged. (bundle.css "Image widget")
8. **Spotify chip** — the renderer emits the design's markup: connected GM `te-sp` (play icon, title, artist muted, kind tag for album / playlist; tracks wrapped in `te-spq` with the "Als Nächstes" segment), everyone else `te-splabel` (note icon); the editor atom `te-spatom` (+ `--selected`, `--loading`). Existing `data-spotify-*` attributes and click handling stay. Global styles in `src/scss/ui/_spotify.scss`. New tokens in `docs/design/tokens.json`: `spotify` (#8fd18a) and `spotify-ink` (#a6e0a1), regenerated with `npm run tokens`. Icons `music`, `play`, `list-plus` added.
9. **`/dev/ui`** — a section per component with sample data, and a 16 / 18 px switch that sets the root font size for the preview session.

## Constraints

- PR into `redesign`. Before it: `npx tsc --noEmit -p tsconfig.app.json`, `ng test --watch=false --browsers=ChromeHeadless`, `ng build`, `ng build --configuration=production` (style budgets).
- The old access indicator and image strip behave exactly as before after their logic moves to the services (their specs stay green).
- `tokens.json` gains two colour tokens; the design system artifact ("the-eighth") should get them too (noted for the user).

## Left to the builder

- Exact icon per tree row type (map pin for places without a thumbnail).
- Filter matching (case- and accent-insensitive substring is enough).
- Expand state default (top level open, deeper closed).
