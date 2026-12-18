# Spotify Play Links Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Spotify links in rich text become chips that start playback in the GM's own running Spotify app.

**Architecture:** A pure link module defines the Markdown format (`[Title – Artist](https://open.spotify.com/<kind>/<id>)`). The renderer and a Tiptap node both use it. `core/services/spotify/` is the only code that talks to Spotify (PKCE login, refresh token in `spotify_connections`, player and lookup calls). A new `/settings` page connects and disconnects, and a new toast service shows errors.

**Tech Stack:** Angular 22 (NgModules, `standalone: false`), Tiptap 3 + `@tiptap/markdown`, marked, DOMPurify, Supabase (RLS), Jasmine/Karma, psql tests.

**Spec:** `docs/superpowers/specs/2026-12-18-spotify-play-links-design.md`

## Global Constraints

- Branch `feature/spotify-play-links`. LF line endings only.
- OAuth Authorization Code with PKCE in the browser, no client secret. Scopes exactly `user-read-playback-state user-modify-playback-state`.
- Client ID from `environment.tenantData[environment.tenant].spotify?.clientId`. Missing means the feature is off (`tde5`).
- Redirect URI: `${window.location.origin}/settings/spotify`. Local login testing runs on `http://127.0.0.1:4200`.
- Access token in memory only. Refresh token only in `spotify_connections`.
- Players and unconnected users: no Spotify request when viewing a text.
- The sanitizer gets no new URI schemes. `ALLOWED_TAGS` gains only `button`, and `ALLOWED_ATTR` gains only `data-spotify-kind`, `data-spotify-id` and `data-spotify-action`.
- Spotify ids match `[A-Za-z0-9]{22}`. Kinds: `track | album | playlist`.
- Label separator is ` – ` (space, U+2013 EN DASH, space). The label carries no "▶".
- Copy (German, exact): "Öffne Spotify auf diesem Gerät", "Spotify Premium erforderlich", "Spotify neu verbinden", "Spotify hat nicht geantwortet", "Als Nächstes", "Einstellungen", "Spotify verbinden", "Trennen", "Verbunden", "Spotify ist für diese Kampagne nicht eingerichtet.". Placeholders: "Spotify-Track", "Spotify-Album", "Spotify-Playlist".
- Buttons use the common classes (`.btn`, `.btn-text`, `.btn-icon`). Component SCSS only arranges them.
- The Karma suite stays green. `bash supabase/tests/run.sh` (in Docker, `postgres:16`) passes.

## Review Focus

1. **Share links with `?si=…` and `/intl-de/` paths.** They must become chips and be written back in canonical form. Tested in Task 2.
2. **A title that contains " – " itself** (e.g. "Song – Live Version"). The label splits at the *last* separator and round-trips unchanged. Tested in Tasks 2 and 9.
3. **An access token that expired while the laptop slept.** The next click refreshes silently and plays. Tested in Task 4 (expired token triggers a refresh, no toast).
4. **A refresh token rotated by another device.** One retry with the token re-read from the row, then "neu verbinden". Tested in Task 4.
5. **A paste of text that merely contains a Spotify URL.** It stays a normal paste: only a clipboard that is exactly one Spotify URL or URI becomes a chip. Tested in Task 9.

---

### Task 1: Spike against a real Dev Mode app (throwaway)

Needs the user: they create the Spotify app in the developer dashboard (Web API; redirect URIs `http://127.0.0.1:4200/settings/spotify` and the production `https://<host>/settings/spotify`) and hand over the **client ID** (not a secret). Spotify desktop app open, Premium account.

**Files:**
- Create (scratchpad only, never committed): `<scratchpad>/spotify-spike/settings/spotify/index.html`

- [ ] **Step 1:** Write one HTML page with inline JS that runs PKCE (S256), stores the verifier in `sessionStorage`, redirects to `https://accounts.spotify.com/authorize`, and on return exchanges the code at `https://accounts.spotify.com/api/token`. Then it has buttons for: devices, play a track (`uris`), play a playlist (`context_uri`) with an explicit `device_id`, queue a track, refresh the token, and the lookups `GET /v1/tracks/{id}`, `/albums/{id}`, `/playlists/{id}?fields=name,owner(display_name)`. Show each response's status and body.
- [ ] **Step 2:** Serve it with `npx http-server <scratchpad>/spotify-spike -p 4200 -a 127.0.0.1` and have the user click through it: once with Spotify active, once with Spotify open but idle.
- [ ] **Step 3: Record the results** in a comment on issue #98 (via the user) and in the spec's "Order of work".
  - If any player endpoint is refused: **stop and report**.
  - If the lookups are refused: in Task 5, `lookup()` uses only oEmbed.
  - Note whether the refresh response contains a new `refresh_token` (rotation).
- [ ] **Step 4:** Delete the spike folder. Nothing to commit.

### Task 2: Link format module

**Files:**
- Create: `src/app/shared/markdown/spotify-links.ts`
- Test: `src/app/shared/markdown/spotify-links.spec.ts`

**Interfaces:**
- Produces:
  ```ts
  export type SpotifyKind = 'track' | 'album' | 'playlist';
  export interface SpotifyRef { kind: SpotifyKind; id: string; }
  export interface SpotifyMeta { title: string; subtitle: string; }  // subtitle '' when unknown
  export interface SpotifyLink extends SpotifyRef, SpotifyMeta {}
  /** `[label](https://open.spotify.com/(intl-xx/)?kind/id(?…)?(#…)?)` at the start of input; groups: 1 label (escaped), 2 kind, 3 id */
  export const SPOTIFY_LINK_START: RegExp;
  export const SPOTIFY_LINK_MARKER = '](https://open.spotify.com/';
  export function parseSpotifyUrl(text: string): SpotifyRef | null;  // whole trimmed text: https URL or spotify:kind:id URI
  export function spotifyUrl(ref: SpotifyRef): string;  // https://open.spotify.com/<kind>/<id>
  export function spotifyUri(ref: SpotifyRef): string;  // spotify:<kind>:<id>
  export function spotifyLabel(meta: SpotifyMeta): string;  // "title – subtitle", or title when subtitle is ''
  export function splitSpotifyLabel(label: string): SpotifyMeta;  // split at the LAST " – "
  export function formatSpotifyLink(link: SpotifyLink): string;  // label escaped with escapeMentionLabel
  export function placeholderTitle(kind: SpotifyKind): string;  // 'Spotify-Track' | 'Spotify-Album' | 'Spotify-Playlist'
  ```

- [ ] **Step 1: Write failing tests** in `spotify-links.spec.ts`:
  - `parseSpotifyUrl('https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT?si=abc')` → `{ kind: 'track', id: '4cOdK2wGLETKBW3PvgPWqT' }`
  - `parseSpotifyUrl('https://open.spotify.com/intl-de/album/1DFixLWuPkv3KT3TnV35m3')` → album ref
  - `parseSpotifyUrl('spotify:playlist:37i9dQZF1DXcBWIGoYBM5M')` → playlist ref
  - `null` for: `https://open.spotify.com/artist/…`, `https://evil.example/track/4cOdK2wGLETKBW3PvgPWqT`, an id of 21 chars, `see https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT` (surrounding text), `javascript:alert(1)`
  - `SPOTIFY_LINK_START.exec('[Song](https://open.spotify.com/intl-de/track/4cOdK2wGLETKBW3PvgPWqT?si=x) rest')` matches and its groups are `Song`, `track`, the id
  - `formatSpotifyLink({ kind: 'track', id: ID, title: 'Song – Live', subtitle: 'Band' })` → `[Song – Live – Band](https://open.spotify.com/track/ID)`, and `splitSpotifyLabel('Song – Live – Band')` → `{ title: 'Song – Live', subtitle: 'Band' }`
  - `splitSpotifyLabel('hier')` → `{ title: 'hier', subtitle: '' }`; a title containing `]` round-trips through format → `SPOTIFY_LINK_START` → `unescapeMentionLabel` → split
- [ ] **Step 2:** Run `ng test --watch=false --browsers=ChromeHeadless --include='**/spotify-links.spec.ts'`. Expected: FAIL (module missing).
- [ ] **Step 3:** Implement `spotify-links.ts`. The label group uses the same character class as `MENTION_LINK_START`. Reuse `escapeMentionLabel` / `unescapeMentionLabel` from `mentions.ts`.
- [ ] **Step 4:** Run the same command again. Expected: PASS.
- [ ] **Step 5:** Commit `Add the Spotify link format (#98)`.

### Task 3: `spotify_connections` table

**Files:**
- Create: `supabase/migrations/037_spotify_connections.sql`
- Test: `supabase/tests/037_spotify_connections.test.sql`
- Modify: `src/types/supabase.ts` (add the table's `Row`/`Insert`/`Update`, by hand, in the style of the neighbouring tables)

**Interfaces:**
- Produces the table `spotify_connections(user_id UUID PK REFERENCES users(id) ON DELETE CASCADE, refresh_token TEXT NOT NULL, updated_at TIMESTAMPTZ NOT NULL DEFAULT now())`.

- [ ] **Step 1: Write the test** (style of `036_combat_session_place.test.sql`, fixture users gm `…0a`, p1 `…0b`, p2 `…0c`). It asserts:
  - p1 inserts their own row; `test.eq((SELECT count(*) FROM spotify_connections), 1::bigint, …)` as p1
  - as p2 and as the GM the count is 0
  - p2 cannot update or delete p1's row: `test.affected(...)` is 0
  - p2 cannot insert a row for p1: `test.denied(...)`
  - anon (`test.login(NULL)`): `test.denied` on select
  - assistant `…0d`: count 0
  - p1 updates and deletes their own row: `test.affected` is 1
- [ ] **Step 2:** Run `bash supabase/tests/run.sh` in Docker (see memory: `postgres:16`). Expected: FAIL (relation does not exist).
- [ ] **Step 3: Write the migration.** Enable RLS. Add four policies `TO authenticated`: select and delete `USING (user_id = auth.uid())`, insert `WITH CHECK (user_id = auth.uid())`, update both. Add a `COMMENT ON TABLE`. No assistant policies, no realtime publication. `REVOKE ALL … FROM anon`.
- [ ] **Step 4:** Run `bash supabase/tests/run.sh` again. Expected: PASS for all files.
- [ ] **Step 5:** Apply the migration to the local DB by hand (`psql` on port 55432, see memory) and update `src/types/supabase.ts`.
- [ ] **Step 6:** Commit `Store Spotify connections per user (#98)`.

### Task 4: Toasts

**Files:**
- Create: `src/app/core/services/toast.service.ts`, `src/app/core/components/toast/toast.component.{ts,html,scss}`
- Modify: `src/app/core/core.module.ts` (declare and export), `src/app/app.component.html` (one `<app-toast></app-toast>` after `<app-popover>`)
- Test: `src/app/core/services/toast.service.spec.ts`, `src/app/core/components/toast/toast.component.spec.ts`

**Interfaces:**
- Produces:
  ```ts
  export interface Toast { id: number; message: string; link?: { label: string; url: string }; }
  export class ToastService {
    toasts$: Observable<Toast[]>;
    show(message: string, options?: { link?: Toast['link']; durationMs?: number }): void;  // default 6000
    dismiss(id: number): void;
  }
  ```

- [ ] **Step 1: Write failing tests.**
  - `show` adds a toast; with `fakeAsync`, it is gone after `tick(6000)`; `dismiss` removes it at once; two toasts stack in call order.
  - Component: renders the message; the link is a `routerLink` with `class="btn-text"`; the close button has `class="btn-icon small borderless"` and calls `dismiss`.
- [ ] **Step 2:** Run with `--include='**/toast*.spec.ts'`. Expected: FAIL.
- [ ] **Step 3:** Implement. The container is fixed at the bottom centre, above the footer, with `role="status"` and `aria-live="polite"`.
- [ ] **Step 4:** Run again. Expected: PASS.
- [ ] **Step 5:** Commit `Add toasts (#98)`.

### Task 5: Spotify login and token handling

**Files:**
- Create: `src/app/core/services/spotify/spotify-config.ts`, `src/app/core/services/spotify/spotify-auth.service.ts`
- Test: `src/app/core/services/spotify/spotify-auth.service.spec.ts`

**Interfaces:**
- Consumes: `ApiService.from('spotify_connections')`, `AuthService.user$` (`isGM`).
- Produces:
  ```ts
  // spotify-config.ts
  export function spotifyClientId(): string | null;  // reads environment, untyped access (`as any`)
  export const SPOTIFY_SCOPES = 'user-read-playback-state user-modify-playback-state';
  export function spotifyRedirectUri(): string;  // `${location.origin}/settings/spotify`

  // spotify-auth.service.ts
  export type SpotifyErrorCode = 'no-device' | 'premium-required' | 'reconnect' | 'failed';
  export class SpotifyError extends Error { constructor(public code: SpotifyErrorCode, message?: string); }
  export class SpotifyAuthService {
    readonly enabled: boolean;              // client id configured
    connected$: Observable<boolean>;        // enabled && user.isGM && own row exists; shareReplay(1)
    connect(): Promise<void>;               // PKCE + redirect; sessionStorage key 'spotify.pkce' = {verifier, state}
    completeConnect(params: { code?: string; state?: string; error?: string }): Promise<void>;  // throws SpotifyError('failed') on a state mismatch or error
    disconnect(): Promise<void>;            // delete own row, drop the token
    fetchApi(path: string, init?: RequestInit): Promise<Response>;  // https://api.spotify.com/v1 + path, Bearer, 401 → refresh + one retry
  }
  ```
- Refresh algorithm (not determined by the signatures):
  ```
  token(): cached access token if expiresAt - 60s > now, else refresh()
  refresh(): stored = row.refresh_token (null → SpotifyError('reconnect'))
    r = POST token endpoint grant_type=refresh_token, refresh_token=stored, client_id
    r ok  → cache access token + expiry; if r.refresh_token → update row (refresh_token, updated_at = now())
    r 400 invalid_grant → reread = row.refresh_token
        reread && reread !== stored → retry the POST once with reread (same handling, no further retry)
        else → SpotifyError('reconnect')
    other failure → SpotifyError('failed')
  ```
  Concurrent callers share one in-flight refresh (keep the pending promise).

- [ ] **Step 1: Write failing tests** with `spyOn(window, 'fetch')`, `createMockApiService()` and a mock auth whose `user$` emits `{ isGM: true }`. Stub `spotifyClientId` through a spied wrapper or by providing the config through a small injectable; the builder picks one.
  - `connected$` is false when the client id is missing, when the user is not a GM (even with a row), and when there is no row; it is true for a GM with a row.
  - `completeConnect` with a matching state POSTs `grant_type=authorization_code`, `code`, `redirect_uri`, `client_id`, `code_verifier` and upserts the refresh token; with a wrong state it throws `failed` and makes no fetch.
  - `fetchApi` with no cached token refreshes first; with an expired token refreshes (Review Focus 3); a 401 refreshes and retries once; a second 401 throws `reconnect`.
  - A refresh response with a new `refresh_token` updates the row; one without leaves it alone.
  - `invalid_grant` with a different token in the row retries with that token and succeeds; with the same token it throws `reconnect` (Review Focus 4).
  - Two parallel `fetchApi` calls cause one refresh POST.
  - `disconnect` deletes the row and the next `fetchApi` throws `reconnect`.
- [ ] **Step 2:** Run with `--include='**/spotify-auth.service.spec.ts'`. Expected: FAIL.
- [ ] **Step 3:** Implement. PKCE uses a 64-char verifier from `crypto.getRandomValues` and an S256 challenge via `crypto.subtle.digest`, base64url-encoded.
- [ ] **Step 4:** Run again. Expected: PASS.
- [ ] **Step 5:** Commit `Connect to Spotify with PKCE (#98)`.

### Task 6: Playback and lookup

**Files:**
- Create: `src/app/core/services/spotify/spotify.service.ts`
- Test: `src/app/core/services/spotify/spotify.service.spec.ts`

**Interfaces:**
- Consumes: `SpotifyAuthService` (`connected$`, `fetchApi`, `SpotifyError`), `SpotifyRef`/`SpotifyMeta`/`spotifyUri`/`spotifyUrl` from Task 2.
- Produces:
  ```ts
  export function spotifyErrorMessage(code: SpotifyErrorCode): string;
  // no-device → 'Öffne Spotify auf diesem Gerät', premium-required → 'Spotify Premium erforderlich',
  // reconnect → 'Spotify neu verbinden', failed → 'Spotify hat nicht geantwortet'
  export class SpotifyService {
    connected$: Observable<boolean>;              // re-exported from auth
    play(ref: SpotifyRef): Promise<void>;          // throws SpotifyError
    queue(ref: SpotifyRef): Promise<void>;         // tracks only; throws SpotifyError
    lookup(ref: SpotifyRef): Promise<SpotifyMeta | null>;
  }
  ```

- [ ] **Step 1: Write failing tests** with a mock auth service:
  - Device choice: the device with `is_active` wins; otherwise the first with `type: 'Computer'`; otherwise `no-device` and no play request.
  - `play` for a track sends `PUT /me/player/play?device_id=<id>` with body `{"uris":["spotify:track:<id>"]}`; for an album/playlist with `{"context_uri":"spotify:album:<id>"}`.
  - `queue` sends `POST /me/player/queue?uri=spotify%3Atrack%3A<id>&device_id=<id>`; any 2xx is success (the spike got 200 with a body, not 204).
  - A 403 response → `premium-required`; a 404 with `reason: 'NO_ACTIVE_DEVICE'` → `no-device`; a 500 → `failed`; a `SpotifyError('reconnect')` from `fetchApi` passes through.
  - `lookup` while connected: a track gives `{ title: name, subtitle: artists joined with ', ' }`, an album the same, a playlist `{ title: name, subtitle: owner.display_name }`.
  - `lookup` while not connected uses `https://open.spotify.com/oembed?url=<spotifyUrl>` → `{ title, subtitle: '' }`, and `fetchApi` is never called; if the API fails, it falls back to oEmbed; if both fail, it returns `null`.
- [ ] **Step 2:** Run with `--include='**/spotify.service.spec.ts'`. Expected: FAIL.
- [ ] **Step 3:** Implement. If the Task 1 spike found the lookups refused, `lookup` uses oEmbed only; drop the API lookup tests in that case.
- [ ] **Step 4:** Run again. Expected: PASS.
- [ ] **Step 5:** Commit `Play, queue and look up Spotify links (#98)`.

### Task 7: Settings page

**Files:**
- Create: `src/app/settings/settings.module.ts`, `settings-routing.module.ts`, `components/settings/settings.component.{ts,html,scss}`, `components/spotify-callback/spotify-callback.component.{ts,html}`
- Modify: `src/app/app-routing.module.ts` (lazy `settings` with `canLoad: [AuthGuardService]`), `src/app/core/services/navigation.service.ts` (entry `{ label: 'Einstellungen', icon: faGear, link: '/settings', gmOnly: true }`, last)
- Test: `components/settings/settings.component.spec.ts`, `components/spotify-callback/spotify-callback.component.spec.ts`

**Interfaces:**
- Consumes: `SpotifyAuthService.enabled`, `connected$`, `connect()`, `completeConnect()`, `disconnect()`; `SpotifyError`, `spotifyErrorMessage`; `ToastService.show`.
- Routes: `''` → `DashboardComponent` > `SettingsComponent`; `'spotify'` → `SpotifyCallbackComponent` (no dashboard), both under `canActivateChild: [AuthGuardService]` as in `drafts-routing.module.ts`.

- [ ] **Step 1: Write failing tests:**
  - Not enabled: shows "Spotify ist für diese Kampagne nicht eingerichtet." and no button.
  - Enabled, not connected: a `.btn` "Spotify verbinden" calls `connect()`.
  - Connected: shows "Verbunden" and a `.btn` "Trennen" that calls `disconnect()`, plus the hint to remove the app under spotify.com → Konto → Apps.
  - Not a GM: the Spotify section is not rendered.
  - Callback: with `?code=c&state=s` it calls `completeConnect({ code: 'c', state: 's', error: undefined })` and navigates to `/settings`; on `SpotifyError` it shows `spotifyErrorMessage(code)` as a toast and still navigates to `/settings`; with `?error=access_denied` it shows "Spotify hat nicht geantwortet".
- [ ] **Step 2:** Run with `--include='**/settings/**/*.spec.ts'`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run again. Expected: PASS.
- [ ] **Step 5:** Commit `Add a settings page with the Spotify connection (#98)`.

### Task 8: Rendering and click handling

**Files:**
- Modify: `src/app/shared/markdown/markdown-renderer.ts`, `src/app/shared/components/markdown/markdown.component.ts` and its `.scss`
- Test: `src/app/shared/markdown/markdown-renderer.spec.ts`, `src/app/shared/components/markdown/markdown.component.spec.ts`

**Interfaces:**
- Consumes: `SPOTIFY_LINK_START`, `SPOTIFY_LINK_MARKER`, `unescapeMentionLabel` (Task 2); `SpotifyService` (`connected$`, `play`, `queue`), `spotifyErrorMessage` (Task 6); `ToastService` (Task 4).
- Changes: `renderMarkdown(markdown, resolve = pendingResolver, options: { spotify?: boolean } = {})`, with the active option held next to `activeResolver` for the duration of the call.
- Output HTML (the builder may adjust the classes, not the structure or the data attributes):
  - `spotify: false`: `<span class="spotify-link" data-spotify-kind="track" data-spotify-id="ID">LABEL</span>`
  - `spotify: true`: the same span containing `<button type="button" class="btn-text spotify-play" data-spotify-action="play">LABEL</button>`, plus for tracks `<button type="button" class="btn-icon small borderless spotify-queue" data-spotify-action="queue" title="Als Nächstes">+</button>`
  - The music icon comes from CSS `::before` on `.spotify-link` (no SVG in the sanitized HTML).

- [ ] **Step 1: Write failing renderer tests:**
  - `[Song – Band](https://open.spotify.com/track/ID?si=x)` with no options → one `span.spotify-link[data-spotify-kind=track][data-spotify-id=ID]` with text `Song – Band`, no `<a>`, no `<button>`.
  - With `{ spotify: true }` → `button[data-spotify-action=play]`, and a queue button only for tracks (an album has none).
  - `[x](spotify:track:ID)` and `[x](javascript:alert(1))` render no `href` and no spotify span (unchanged sanitizer).
  - Raw HTML `<button data-spotify-action="play">x</button>` in the text stays escaped text.
  - An ordinary `https://example.org` link keeps `target="_blank"`.
- [ ] **Step 2: Write failing component tests** (provide a mock `SpotifyService` with a `BehaviorSubject<boolean>` as `connected$` and a mock `ToastService`):
  - Not connected: no buttons, and a click on the span calls nothing and does not propagate to a parent click listener.
  - Connected: clicking play calls `play({ kind: 'track', id: ID })`; clicking queue calls `queue(...)`; the host gets the `spotify-enabled` class.
  - Flipping `connected$` to true re-renders with buttons.
  - `play` rejecting with `SpotifyError('no-device')` shows "Öffne Spotify auf diesem Gerät"; with `reconnect` the toast links to `/settings` with label "Einstellungen".
  - While `play` is pending, the play button has class `pending` and a second click does nothing.
- [ ] **Step 3:** Run with `--include='**/markdown*.spec.ts'`. Expected: FAIL.
- [ ] **Step 4:** Implement. Add a `marked` extension `spotify` next to `mention`: `start` finds `SPOTIFY_LINK_MARKER` and walks back to `[`, as the mention one does. Add `button` and the three data attributes to `PURIFY_CONFIG`. In the component, combine `text$` with `spotify.connected$` in the existing `switchMap` pipeline, and extend the click handler for `[data-spotify-action]`.
- [ ] **Step 5:** Run again. Expected: PASS.
- [ ] **Step 6:** Commit `Show Spotify links as play chips (#98)`.

### Task 9: Editor node and paste

**Files:**
- Modify: `src/app/shared/markdown/editor-extensions.ts`, `src/app/shared/markdown/editor.ts`, `src/app/shared/components/rich-text-editor/rich-text-editor.component.ts` (+ `.scss` for the chip in the editor)
- Test: `src/app/shared/markdown/editor-extensions.spec.ts`, `src/app/shared/components/rich-text-editor/rich-text-editor.component.spec.ts`

**Interfaces:**
- Consumes: Task 2 (everything); `SpotifyService.lookup` (Task 6).
- Produces:
  ```ts
  export interface SpotifyLinkOptions { lookup?: (ref: SpotifyRef) => Promise<SpotifyMeta | null>; }
  export const SpotifyLinkNode: Node<SpotifyLinkOptions>;  // name 'spotifyLink', inline, atom, attrs kind/id/title/subtitle
  export function createEditorExtensions(suggestion?: Partial<MentionOptions['suggestion']>, spotify?: SpotifyLinkOptions): AnyExtension[];
  // RichTextEditorConfig gains: lookupSpotify?: (ref: SpotifyRef) => Promise<SpotifyMeta | null>;
  ```

- [ ] **Step 1: Write failing tests** in `editor-extensions.spec.ts` (with `load()` as in the existing spec):
  - `[Song – Live – Band](https://open.spotify.com/intl-de/track/ID?si=x)` reads as a `spotifyLink` node `{ kind: 'track', id: ID, title: 'Song – Live', subtitle: 'Band' }`, and `getMarkdown()` gives `[Song – Live – Band](https://open.spotify.com/track/ID)` (Review Focus 2).
  - An already canonical link round-trips byte for byte; a mention and an ordinary link next to it are unaffected.
  - `editor.getText()` contains the label.
  - Paste (call the plugin's `handlePaste` through `editor.view.someProp('handlePaste', …)` with a `ClipboardEvent` carrying `text/plain`): exactly `https://open.spotify.com/track/ID?si=x` inserts a node with title "Spotify-Track"; once the lookup resolves `{ title: 'Song', subtitle: 'Band' }` (await a resolved promise), the node has those attrs.
  - A lookup that resolves after the node was deleted changes nothing and doesn't throw; a lookup that returns `null` leaves the placeholder.
  - Pasting `hör mal https://open.spotify.com/track/ID` is not intercepted: `handlePaste` returns false (Review Focus 5).
  - `spotify:album:ID` pastes as an album node with "Spotify-Album".
- [ ] **Step 2:** Run with `--include='**/editor-extensions.spec.ts'`. Expected: FAIL.
- [ ] **Step 3: Implement** `SpotifyLinkNode` with `Node.create`:
  - `markdownTokenName: 'spotifyLink'`, a tokenizer on `SPOTIFY_LINK_START` (as `MarkdownMention`), `parseMarkdown` via `splitSpotifyLabel(unescapeMentionLabel(label))`, `renderMarkdown` via `formatSpotifyLink`.
  - `renderHTML` as `span.spotify-link` with the label text; `renderText` gives the label.
  - Paste goes through `addProseMirrorPlugins` with `handlePaste`. Set the extension's `priority` above StarterKit's link so it runs before autolink.
  - After a lookup, find the node by `kind`, `id` and placeholder title in the current doc, then `setNodeMarkup`.
  - Register it in `createEditorExtensions`, pass `config.lookupSpotify` from `editor.ts`, and have the component inject `SpotifyService` and pass `ref => spotify.lookup(ref)`.
- [ ] **Step 4:** Run with `--include='**/editor-extensions.spec.ts' --include='**/rich-text-editor*.spec.ts'`. Expected: PASS. In the component spec, provide a mock `SpotifyService` (otherwise `NullInjectorError`); check every spec that declares `RichTextEditorComponent` and add the mock there (grep `RichTextEditorComponent` in `*.spec.ts`).
- [ ] **Step 5:** Commit `Turn pasted Spotify links into chips in the editor (#98)`.

### Task 10: Docs, full checks, manual check

**Files:**
- Modify: `CLAUDE.md` (migration list: `037` `spotify_connections`; a short *Spotify* section under Architecture: link format, `core/services/spotify/`, client ID in the environment and the single-campaign assumption, redirect URI, `127.0.0.1` for local login; Shared Components list: none; Setup: optional `spotify: { clientId }` in `tenantData`), the spec's "Order of work" with the spike result.

- [ ] **Step 1:** Update the docs.
- [ ] **Step 2:** Run `ng test --watch=false --browsers=ChromeHeadless`. Expected: all pass, count above 1189.
- [ ] **Step 3:** Run `bash supabase/tests/run.sh`. Expected: all ok.
- [ ] **Step 4:** Run `npx tsc --noEmit -p tsconfig.app.json` and `ng build --configuration=production`. Expected: no errors.
- [ ] **Step 5: Manual check with the user** on `http://127.0.0.1:4200`, with `spotify.clientId` set in the local environment:
  - connect, reload, play a track, a playlist and an album, queue a track
  - a second browser profile as the same GM works without reconnecting
  - a player account sees plain labels, and the Network tab shows no `spotify.com` requests
- [ ] **Step 6:** Commit `Document Spotify play links (#98)`.
