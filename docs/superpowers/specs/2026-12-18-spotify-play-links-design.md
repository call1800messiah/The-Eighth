# Spotify play links in rich text (#98)

## Why

While prepping, the GM notes which track plays at which moment, right in
session notes, NPC descriptions, quests and the like. At the table, one
click starts that track in the Spotify desktop app already running on the
GM's laptop. No searching in Spotify mid-session.

## Goals

- A Spotify link pasted into any rich-text field becomes a chip:
  music icon, title, artist.
- For a GM with Spotify connected, clicking the chip starts playback in
  their own running Spotify app (Spotify Connect). Tracks, playlists and
  albums.
- Secondary action on the chip: "Als Nächstes" (add to queue).
- Connect once on a new settings page; stay connected across reloads and
  devices until Spotify forces a new login.
- Clear German error toasts: no device, no Premium, login expired.

## Non-goals

- No in-browser player (Web Playback SDK), no playback on players' devices.
- No playlist browser or search in the app.
- No starting music from flow items (later idea: attach a track to a flow
  item so it starts when the item becomes "Jetzt").
- The settings page is a minimal home for this one setting; it gets its
  real shape in the upcoming design rework.

## Anti-goals

- Players or unconnected users must never trigger a Spotify request, not
  even a metadata lookup at render time.
- The sanitizer must not get looser: no new URI schemes, no arbitrary
  `spotify:` or `javascript:` hrefs.
- A text with chips must stay readable everywhere else (Claude over MCP,
  plain-text previews, exports).

## Constraints

- Spotify app in Development Mode: the app owner needs Premium; at most 5
  authorized users per client ID. Playback control needs Premium.
- OAuth Authorization Code with PKCE, entirely in the browser: no client
  secret, no server component. Scopes `user-read-playback-state`,
  `user-modify-playback-state`.
- Spotify rotates refresh tokens on PKCE refresh: each refresh may return a
  new refresh token, and the stored one must be replaced.
- Spotify only accepts HTTPS redirect URIs, or loopback IPs
  (`http://127.0.0.1:4200`, not `localhost`). Local dev runs on
  `127.0.0.1:4200` when testing the login.
- Spotify tightened Dev Mode in Feb 2026. Keep everything that talks to
  Spotify in one service, so a rule change touches one file.
- Single-campaign model: the client ID is per tenant in the environment
  file. Multi-campaign later means the client ID moves to per-campaign
  config, since other GMs need their own Dev Mode client ID.
- `tde5` stays compatible: with no client ID configured, the feature is
  off (chips render as labels, settings say Spotify is not set up).

## Approaches

**Where the login is stored**

- **A. Supabase table (chosen).** `spotify_connections`, one row per user,
  RLS limited to the user's own row. Survives reloads, works on a second
  device. Costs a migration, a DB test and rotation handling.
- B. Browser storage only. Simpler, but connect again on every device and
  after clearing site data. Rejected: the GM wants to log in once.

**How a chip is stored in Markdown**

- **A. Ordinary https link (chosen):**
  `[Title – Artist](https://open.spotify.com/track/<id>)`. The app
  recognizes the Spotify URL and draws a chip; anywhere else it is a
  working link. DOMPurify already allows `https`, so nothing loosens.
- B. `[▶ Title – Artist](spotify:track:<id>)`, as first sketched in the
  issue. Dead link outside the app, and the renderer would need a narrow
  exception for the `spotify:` scheme. Rejected.

## Design

### Markdown format

```
[Title – Artist](https://open.spotify.com/<kind>/<id>)
```

- `kind` is `track`, `album` or `playlist`; `id` is Spotify's base-62 id
  (`[A-Za-z0-9]{22}`).
- The label carries no "▶"; the chip adds the icon. Label escaping follows
  the mention label rules (`]` and `\` escaped).
- Recognized on read: any Markdown link whose URL is
  `https://open.spotify.com/` with an optional `intl-xx/` segment, then
  kind and id, ignoring query string (`?si=…`) and fragment. Old
  hand-written Spotify links therefore also become chips. Written back in
  the canonical form above (no `intl-`, no query).
- A bare pasted URL in the editor becomes a chip (see Editor). A bare URL
  that is not a Markdown link, in old texts, stays an autolink, which is
  fine.
- `markdownToPlainText()` already reduces links to their label; no change.
- Mentions are unaffected: these are not mentions, the `mentions` table and
  backlinks do not see them.

### Data: `spotify_connections` (migration 037)

| column | type | |
|---|---|---|
| `user_id` | uuid PK, FK `users(id)` on delete cascade | |
| `refresh_token` | text not null | |
| `updated_at` | timestamptz not null default now() | |

- RLS on; select, insert, update, delete only `TO authenticated` where
  `user_id = auth.uid()`. GMs get no special read access.
- No assistant policies: Claude has no business with these tokens. No
  `COMMENT` needed for `assistant_schema()` since the assistant can't read
  it (a short table comment is still good practice).
- Not in the realtime publication; nothing watches it.
- Test `037_spotify_connections.test.sql`: a user reads and writes only
  their own row; another player and a GM see nothing and cannot update or
  delete it; anon sees nothing.

### Config

`environment.tenantData[tenant].spotify?.clientId`. Missing means the
feature is off for that tenant. Redirect URI:
`${window.location.origin}/settings/spotify`. The Spotify app's dashboard
lists both the production URL and `http://127.0.0.1:4200/settings/spotify`.

### `SpotifyService` (core, the only code that talks to Spotify)

- `connected$`: whether the current user has a connection. Read once from
  `spotify_connections` after login (and after connect/disconnect).
  `false` without a client ID, without a GM role, or without a row.
- `connect()`: makes a PKCE verifier and state, keeps them in
  `sessionStorage`, and sends the browser to Spotify's authorize URL.
- `completeConnect(code, state)`: checks the state, exchanges the code at
  `https://accounts.spotify.com/api/token`, upserts the refresh token, keeps
  the access token and its expiry in memory.
- `disconnect()`: deletes the row, forgets the access token. (Spotify
  offers no token revocation endpoint; the user can remove the app in
  their Spotify account settings. The settings page says so.)
- Access token: memory only. Refreshed when missing, expired, or a call
  returns 401 (retry the call once). Every refresh writes the new refresh
  token, if Spotify returned one, to the row.
- Two devices refreshing at once: if refresh fails with `invalid_grant`,
  re-read the row; if it holds a different token (another device rotated
  it), refresh with that one, once. If that fails too, the connection is
  dead: show "Spotify neu verbinden" and leave the row for the settings
  page to replace.
- `play(kind, id)`: `GET /me/player/devices`; pick the active device, else
  the first of type `Computer`, else none → "no device" error.
  `PUT /me/player/play?device_id=…` with `uris: ['spotify:track:<id>']` for
  a track, `context_uri: 'spotify:<kind>:<id>'` for album/playlist. The
  explicit `device_id` wakes an idle but open app.
- After playing, `PUT /me/player/repeat?state=…&device_id=…`: `track` for
  a track (scene music loops), `context` for an album or playlist (the whole
  thing loops). Repeat is a setting of the player, so every play sets it
  again and a looping track never carries over into the next album. A
  failure here is ignored: the music is already playing. (Added after the
  manual check, at the GM's request.)
- `queue(kind, id)`: `POST /me/player/queue?uri=…&device_id=…`. Tracks
  only; the chip offers "Als Nächstes" only on tracks, since the queue
  endpoint takes single items.
- `lookup(kind, id)`: metadata for a new chip, see Editor.
- Errors map to toasts:
  - no device → "Öffne Spotify auf diesem Gerät"
  - 403 / `PREMIUM_REQUIRED` → "Spotify Premium erforderlich"
  - refresh failed / token revoked → "Spotify neu verbinden" (links to
    `/settings`)
  - anything else → "Spotify hat nicht geantwortet"

### Toasts (new, core)

There is no toast or snackbar in the app yet. Add a small `ToastService`
(`show(message, { link? })`) and a `ToastComponent` placed once in the app
layout: bottom of the screen, a few seconds, dismissable, stacked. German
text. Styled with the common button styles; other features may use it
later.

### Settings page

New lazy `SettingsModule` at `/settings`, behind `AuthGuardService`, with a
sidebar entry "Einstellungen". For now it has one section, "Spotify":

- no client ID for the tenant: "Spotify ist für diese Kampagne nicht
  eingerichtet."
- not a GM: section hidden (players can't use chips anyway).
- not connected: short explanation (Spotify Premium, the desktop app must be
  open) and "Spotify verbinden".
- connected: "Verbunden" and "Trennen", plus the hint about removing the
  app in the Spotify account.

`/settings/spotify` is the OAuth callback: it calls `completeConnect()`
with `code`/`state` (or shows Spotify's `error`), then navigates to
`/settings`.

### Editor (Tiptap)

- New inline atom node `spotifyLink`, attrs
  `{ kind, id, title, subtitle }`, rendered in the editor as a non-editable
  chip (icon, "title – subtitle"). Deleted like a mention (backspace).
  Clicking it in the editor does nothing.
- Markdown: its own tokenizer, run before marked's link tokenizer (like the
  mention one), for links whose URL matches the Spotify pattern. Serializes
  to the canonical form. The label is split back into title and subtitle at
  the last " – "; a label without one is all title.
- Paste: a paste rule on bare Spotify URLs (`open.spotify.com` with optional
  `intl-xx/`, and `spotify:<kind>:<id>` URIs) inserts a `spotifyLink` with
  a placeholder title ("Spotify-Track" / "-Album" / "-Playlist"), then
  fills title and subtitle once `lookup()` answers, unless the node was
  deleted meanwhile. The editor emits the change then like any edit.
- `lookup()`:
  - connected: Web API `GET /tracks/{id}` (subtitle = artists joined with
    ", "), `/albums/{id}` (artists), `/playlists/{id}?fields=name,owner`
    (subtitle = owner's display name).
  - not connected, or the API call fails: Spotify's oEmbed endpoint
    (`https://open.spotify.com/oembed?url=…`, CORS-open, no auth; checked
    2026-12-18). It gives the title only, so no subtitle.
  - both fail: the placeholder stays.
- Anyone can paste a link (players included); only the lookup source
  differs. Players who paste only cause the oEmbed request, at paste time,
  from their own action. That does not break the anti-goal about render
  time.

### Rendering (`markdown-renderer.ts`)

- A `marked` extension (mirroring `mention`) turns a Spotify link into
  `<span class="spotify-link" data-spotify-kind="track"
  data-spotify-id="…">` with a music icon and the escaped label. A span, not
  an `<a>`: it is never a navigable link in the app, so the `target=_blank`
  hook and the URI allow-list stay as they are.
- Kind and id come only from the regex match (`track|album|playlist`,
  `[A-Za-z0-9]{22}`), so the attributes can hold nothing else.
  `data-spotify-kind` and `data-spotify-id` join `ALLOWED_ATTR`.
- Rendering is the same for every viewer; whether it is interactive is
  decided in the component.

### Click handling (`MarkdownComponent`)

- The component subscribes to `SpotifyService.connected$` and puts a
  `spotify-enabled` class on its host when true. CSS shows the chip as a
  button (and the "Als Nächstes" control on tracks) only under that class;
  otherwise it is a plain label with a music icon.
- The existing click listener also handles `.spotify-link`: stop
  propagation (info boxes open on click), and if connected, call `play()`
  or, for the queue control, `queue()`. Not connected: nothing happens, no
  request.
- While a play request runs, the chip shows a pending state; success needs
  no toast.
- The queue control is a small separate element inside the chip; its exact
  look (icon button vs. context menu) is the builder's call within the
  common button styles.

## Acceptance criteria

- [ ] Connect/disconnect Spotify on `/settings`; the connection survives a
      reload and works on a second device.
- [ ] Pasting a track, playlist or album link creates a chip with title and
      artist (title only when not connected).
- [ ] Chip round-trips: save → reload → edit shows the same chip; the stored
      text is a working `open.spotify.com` link.
- [ ] Click starts playback in the open desktop app within about a second;
      an idle but open app is woken via `device_id`.
- [ ] Players and unconnected users see a non-interactive label; no Spotify
      requests from their clients when viewing.
- [ ] Sanitizer still rejects `spotify:` and `javascript:` hrefs; span
      attributes only ever hold a valid kind and id.
- [ ] Error toasts for no device, no Premium, expired login.
- [ ] `tde5` without a client ID: chips render as labels, settings say not
      set up.
- [ ] DB test for `spotify_connections` passes; the Karma suite stays green.

## Order of work

1. **Spike first**, before the migration or any UI: against a real Dev Mode
   client ID, run the PKCE login, `/me/player/devices`, `/me/player/play`
   (track and playlist, with an idle app), `/me/player/queue`, and the
   lookups `/tracks`, `/albums`, `/playlists`. The issue says the player
   endpoints are still listed as available after Feb 2026; the lookups
   were not checked.
   - Player endpoints refused: stop and report; the feature does not work.
   - Lookups refused or limited (e.g. playlists the user doesn't own): go
     on with oEmbed as the only lookup (title only). The " – " split stays
     harmless.
   **Result (2026-12-18, Dev Mode app, Premium):** everything works. PKCE
   login and token exchange 200 (`expires_in` 3600, both scopes granted);
   devices 200; play 204 for track, album and playlist, including on a
   desktop app reported as inactive (woken via `device_id`); queue 200 (with
   a body, not 204, so treat any 2xx as success); lookups of track, album
   and a user's own playlist 200 with name/artists/owner; oEmbed 200 with
   the title. Refresh token rotation was not exercised; the design handles
   both cases.
2. Then migration and DB test, `SpotifyService`, toasts, settings page,
   renderer and click handling, editor node and paste.

## Calls made while reviewing (not discussed)

- The sidebar entry "Einstellungen" is shown to GMs only, while Spotify is
  its only content.
- Old hand-written links such as `[hier](https://open.spotify.com/track/…)`
  become chips labelled "hier". Accepted: the label is the author's own
  text.

## Left to the builder

- Toast look and timing, within the common styles.
- The chip's exact markup and icon (FontAwesome music/play), and how the
  queue control appears.
- Where the sidebar entry sits.
- Spec structure; mock `fetch` for Spotify calls.
- The exact paste-rule implementation in Tiptap (paste rule vs. a
  `handlePaste` plugin), as long as both URL forms work.
