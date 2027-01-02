# the-eighth

The interface of **the-eighth**, the campaign app for *Das Achte* (DSA 4 · Myranor). It is built for laptops and tablets at the table: a GM behind the screen who has to find things fast, and players who browse people, quests and their own notes. Dark, calm, readable for a whole evening: clear glass panes floating over a deep-sea void, held by fine gilded floral ornaments, with one warm accent that always means "this one, now".

Source: the UI brainstorm and the design canvas "the-eighth — UI directions" (direction A2 and the panel/people screens), December 2026. The current app's theme (`src/scss/the-eighth.scss`) supplied the yellow that the brass accent grew from and the per-type energy colours.

## Principles

- **The rail goes somewhere, the panel looks something up.** A click in the nav rail changes the main view. Everything that should not cost the GM their place (search hits, links inside notes) opens in the lookup panel on the right.
- **The session flow is a document.** Several items open at once, full detail inline, scrolled like one long prep file. Items are told apart by type, not by heavier frames.
- **One accent.** `accent` (brass in Das Achte) marks the primary action, the active nav entry and links. The flow has no "current item" marker: the GM's place in the evening is not tracked by the app. If two things carry the accent, one of them is wrong.
- **Text scales with the reader.** All type and spacing is in rem. The root size is a per-user setting ("Textgröße", 16 or 18 px, default `base-default` = 18 px); nothing in the layout may assume a fixed pixel size.
- **Universal tools live in one place.** Lookup, character panel, dice, roll log, soundboard and scratchpad sit in the tool strip on the right edge, identical on every page, each with an icon and a short label.
- **Edit where you read.** Each section has a pencil that turns that section into fields in place; the right panel is for lookups and tools, never for editing.
- **Everything interactive shows a pointer.** Only text entry shows the text cursor. See the Button component.
- **Entries are always shown in full.** No fading, no "show more": an info entry is as long as its text.
- **Empty is invisible.** A category with no entries is shown to nobody; an "Eintrag hinzufügen" button picks the category instead.
- **Rights decide the controls, not the layout.** Players and GM see the same screens. The GM gets − / + on every value, menus and ticks; a player changes only their own characters. Where a number could give away something hidden (enemy LeP, how many sub-quests exist), players get a rough state or nothing.
- **Status colours are fixed.** `accent` (gold) = on turn / current; `teal` = you, your own characters, done; `alert` = wounds and penalties, enemies.
- **Lists show everything.** Every entry of a list is shown at once (sessions, achievements, timeline). No "n more follow" hints and no paging; filters and chips narrow the list instead.
- **Finished looks like open, only hidden.** Completed projects and quests use the same card or row as open ones (same type, size and weight, only faded to about 55 % opacity; never struck through or made smaller) and are hidden by default behind a checkbox ("Abgeschlossene zeigen", "Erledigte zeigen"). Never tabs, chips or a separate compact list for finished items.
- **Scrollbars are quiet:** thin, no track, a faint thumb that turns gold on hover (see Scrollbar). Never the browser default.
- **Pictures are not framed in gold:** round portraits, avatars and achievement medals carry no gold ring. Gold marks actions and states; a ring on a portrait only appears as a state (selected, overdue).
- **Everything clickable has a hover state:** if it reacts to a click, it reacts to the pointer first, besides `cursor: pointer`. Buttons, chips and steppers: lighter surface or gold border. Icon buttons: a tinted background. Rows: a light background. Pictures, portraits, tiles and medals: a 2 px gold ring and slightly brighter. Bars: a gold hairline and a brighter fill. Access indicators: a ring in their own colour. Tabs: brighter text and a faint gold underline. Text links: underline.
- **Pills breathe.** Every pill (badges, chips, role and type tags, status) has horizontal padding of at least 8 px on each side; a pill is never sized to its text alone.
- **Show text as written.** Note bodies render their Markdown as stored; the app never guesses structure from it (no splitting a quote into context and quote).

## Content

- UI copy is German, short and plain: "In den Ablauf", "Seite öffnen", "Zurück zum Ablauf". Campaign content keeps the GM's own words.
- Labels are nouns in uppercase via the `label` style (Spotlight, Interessen, Erwähnt in), never sentences.
- Counts and states are terse: "7 Treffer", "23 min — dran!", "eingeklappt".
- No emoji anywhere. Icons are simple 2 px stroke icons at 16–20 px.

## Colour

One dark theme, "Das Achte (dunkel)". The page is a void (`bg-top` fading into `ground`) with large soft light spots and, where the theme has one, a background image (`bg-light`, `bg-light-soft`); content sits on glass (`glass`, `glass-item`, `glass-edge`). The opaque grounds `surface-rail` → `surface` → `surface-raised` → `surface-hover` → `surface-active` remain for popovers and for devices where the glass is switched off. Text uses `ink` for headings, `ink-soft` for body copy inside items, `ink-muted` for labels and metadata; all pass 4.5:1 on every ground.

- `accent` (with `accent-ink` on it and `accent-tint` behind it) is the only accent; see Principles.
- `ornament-light` → `ornament` → `ornament-deep` is the ornament colour (gilt in Das Achte), always as a gradient on thin lines and leaves, plus `ornament-hair` for edge hairlines. Ornament is decoration and never carries meaning; the accent is meaning and never decorates. In Das Achte the gilt is warmer and darker than the brass accent on purpose; if the two start to blur on a screen, move the accent, not the ornament.
- `teal` is the secondary accent for "in range" states (spotlight bars, 'im Panel', soundboard).
- `alert` / `alert-ink` / `alert-tint` mean "needs attention", e.g. a PC overdue for spotlight or the Live chip. They are not used for errors unless the app gains a separate error state.
- Flow item types each own one colour, shown as a 4 px left edge (`edge-width`) and a tinted badge: `type-note` (grey), `type-person` (teal), `type-quest` (violet), `type-place` (blue). Quests were gold in the first mockups; violet keeps them from being confused with brass.
- `line` is decorative only (1.4:1). Anything a user operates (inputs, secondary buttons) uses `line-control` (3.5:1).
- Energy bars keep one colour per type, whatever their fill: `energy-lep`, `energy-aup`, `energy-asp`, `energy-kap`, `energy-erp`; `energy-over` and `energy-under` mark values above max and below zero.
- The access indicator reuses existing colours: `alert` (creator only), `accent` (some players), `teal` (everyone), each with its own icon.

Colour tokens whose note starts with "Theme:" change per campaign; see Campaign themes.

## Type

Inter for the interface, Spectral for page titles and the app name (both from Google Fonts). Scale factor 1.2 on a 1 rem base:

| style | size | use |
| --- | --- | --- |
| `title` | 2.074 rem, Spectral 600 | App name, rare |
| `page` | 1.728 rem, Spectral 600 | Page titles: "Tag 6 der Konvoifahrt", "Personen" |
| `section` | 1.44 rem, Inter 600 | Section headings inside a page |
| `entry` | 1.2 rem, Inter 600 | Flow item and entity titles |
| `body` | 1 rem / 1.5 | Running text |
| `small` | 0.875 rem | Secondary lines, menus, panel metadata |
| `label` | 0.75 rem, 600, uppercase, 0.08em tracking | Labels and badges |

Prose inside items is capped at `measure` (44.44em) so lines stay readable on a 2560 px screen.

## Spacing and shape

Spacing runs on a 0.25 rem grid, `space-1` to `space-7`; because it is rem, it grows with the user's text size. Radii are fixed: `radius-sm` for nav links, `radius-md` for buttons and inputs, `radius-lg` for flow items and cards, `radius-pill` for badges and chips. Anything clickable is at least `touch-min` (44 px) in one dimension, for tablets.

## Campaign themes

Each campaign picks one theme. A theme may change exactly these things, and never type, spacing, radii or layout:

1. **Background colours:** `ground`, `bg-top`, `bg-light`, `bg-light-soft`.
2. **Background image (optional):** one image per theme, drawn between the colour gradient and the light spots, `background-size: cover`, fixed while the page scrolls. With an image, `bg-scrim` is laid over it so the panes keep their text contrast; the light spots can stay or be set to transparent if the image brings its own light.
3. **Accent:** `accent`, `accent-ink`, `accent-tint`.
4. **Glass edge:** `glass-edge`.
5. **Ornament set:** a corner piece and a crest in the theme's asset group, coloured by `ornament-light` → `ornament` → `ornament-deep`; or none, in which case `ornament-hair` is transparent and panes show only their glass edges. Replacement ornaments must keep the anchor points described in the Ornaments group.

Everything else (ink, type colours, alert, LeP) is shared, so a person who plays in two campaigns reads the same signals in both.

| | Das Achte (Tiefsee) | tde5 (Wald) |
| --- | --- | --- |
| Ground | near-black with blue, `#020408` | near-black with green, `#050805` |
| Light spots | cold sea light | light through the canopy |
| Background image | none | forest image (to be chosen) |
| Accent | brass `#e3cc5a` | green `#72a67f` (its current primary colour) |
| Ornaments | gilded floral corners and crests | none for now, or its own set later |

## Panes, glass and ornament

- **Background:** a vertical gradient from `bg-top` to `ground` with two or three `bg-light` spots, 600–900 px wide, fading out by 72 % of their radius. They are blurry by construction, so panes need no backdrop blur. Keep them still or drift them very slowly; never animate them behind reading.
- **Panes** (rail, main view, lookup panel): `glass` fill, a 1 px `glass-edge` on the left and right only, no rounded corners, a deep shadow below. Content starts 44–46 px below the top edge to clear the ornament.
- **Ornament per pane:** four floral corners (`assets/Ornaments/corner.svg`) that curl around the pane's corners and grip down its sides, a crest (`crest.svg`) centred on the top edge, a smaller crest (70 %) on the bottom edge, and a `ornament-hair` line between the corners. Nothing else is ornamented: flow items, cards and controls inside a pane stay plain glass (`glass-item`, half-strength `glass-edge`, `radius-md`).
- **Readability:** over the brightest light spot, `ink` stays around 10:1 and `ink-muted` around 5:1 on `glass`. Don't raise `bg-light` above 0.35 or place panes with less than `glass` fill.

## Layout and core patterns

- **App frame:** nav rail (`rail-width`) · main view · right panel (`panel-width`, closable: lookup or a tool) · tool strip (`toolstrip-width`). On tablets the panel overlays the main view.
- **Nav rail:** campaign switcher at the top (campaign name in Spectral, rule system below), grouped sections (Spieltisch: Übersicht, Sessions, Kampf · Welt: Personen, Orte, Gegner, Abenteuer, Galerie, Projekte · Werkzeuge: Notizen, Inventar, Regeln, Achievements · Spielleitung (GMs only): Entwürfe), account block at the bottom with Kampagne wechseln, Profil, Abmelden. Group labels use the `label` style in `ink-soft` with an `ornament-hair` line beneath them (in themes without ornaments, a half-strength `glass-edge` line). Active entry: `surface-active` with a 3 px `accent` inner edge. A running session shows an `alert` dot beside Sessions.
- **Flow item:** `surface`, `radius-lg`, type edge on the left, header strip with type badge and `entry` title, body padded with `space-4`. A chevron at the right of the header shows open (down) or closed (right); collapsed items show only the header, with no extra status text. No item is highlighted as current.
- **Lookup panel:** search field, filter chips by type, results grouped by type with the first hit preselected; an opened entry shows a back button and a trail ("7 Treffer › Tajura › Meral"). Actions: "In den Ablauf" (primary) and "Seite öffnen".
- **Live chip:** on every page while a session is live, `alert-tint` with an `alert` dot: "Live · <Session> — zurück zum Ablauf".
- **Spotlight bar:** the PCs side by side, each a column of portrait (56 px circle, no ring; an `alert` ring only once overdue), first name, minutes since their last beat (`small`, `ink-muted`; `alert-ink` once overdue) and a 5 px bar that fills with idle time (`teal`, then `alert`). Clicking a PC logs a beat. Session clock, stop and settings sit at the right.

- **Buttons:** see the Button component for every kind (primary, secondary, ghost, compact, icon only, icon + text, value, stepper, add, chip, toggle, tool) and when to use which.
- **Person page:** a 200 px portrait with name, title, profession, tags and facts (AP and AP ausgegeben only when not 0; relatives never here); achievements below as a medal row that wraps freely; the energy strip (EnergyBar) above the tabs. Tabs: **Informationen** (InfoWidgets per category, relatives in their own widget), **Werte** (the eight main attributes in one row, all other attributes below; advantages and disadvantages side by side; feats in their own row, in columns by category; talents, spells, liturgies grouped by category as RuleRows), **Kampf** (initiative roll, combat values with computed bases marked "berechnet", attacks as editable rows; combat feats stay on Werte), **Bilder** (every image tagged with the person, as an ImageGrid). Which attributes are main ones comes from a group flag on the attribute definitions.
- **Character panel (Held):** opened from the tool strip and kept open while navigating. Character picker ("Werte für"), AP, a roll **modifier** stepper that applies to the next roll and then resets, the **last roll** result, energies, attacks with AT / PA / TP value buttons and a TP ± stepper, attributes, then talents with the **Angeheftet** group first. It uses the same value components as the Werte tab.
- **Rolling:** tapping a value button rolls it with the current modifier and writes to the roll history; the result also shows in the panel.
- **Player and character:** a person's owner is its player. A player may own several characters, and all of them count as "you" (teal frame, "Du"). Characters owned by the GM act as NPCs.

### Combat

- **Kampf** is its own view in the nav; the session stays one click away. There is one running fight at a time, so there is no "Kampf beenden" (planning fights ahead is backlog).
- **Turn bar** (TurnBar) above everything, then the damage requests from players (pre-filled SP = TP − RS, Übernehmen / Ablehnen), then the combatants.
- **Karten** view: CombatantCards in three columns, sorted by initiative. **Karte** view: for the GM the initiative list (InitiativeOrder rows) beside the map; for players a strip of portrait tiles over the top of the map. Only the GM moves tokens.
- Clicking a combatant opens it in the right panel: for enemies the copied stat block with AT / PA / TP, the last roll and target buttons; "Hinzufügen" opens the add panel there (Gegner with variants, Anzahl, INI würfeln · Personen · Frei).
- Players' character panel puts attacks first and shows whether their damage request still waits for the GM ("Wartet auf SL").
- A player's initiative roll on the Kampf tab goes straight into the fight.

### Enemies

- **Gegner** list like Personen: EnemyCards grouped by category; a card opens the type's page (image, access, "In den Kampf", "Als NSC anlegen", stat block; a variant marks values that differ from its base with a gold dot and the base value in the tooltip).
- Players get "Gegner" under Welt: only revealed types, image and name, no page (yet). A notes section per type, where players write and the GM reveals lore, is planned.

### Places and quests

- **Lists** are TreeLists: alphabetical, any depth, two columns. Quests show ticks and progress to the GM only.
- **Pages** start with a PageHeader (image, path, name, type, facts), then InfoWidgets on the left and side widgets on the right (Personen hier, Bilder, Erwähnt in; for quests the sub-quest tree and Beteiligt). Only the GM marks quests done.

### Images

- **Galerie** under Welt: filters in one block (Art as chips, Markierung with removable tags, Unterorte, Nur ohne Markierung, Sichtbarkeit for the GM, Sortierung), then the ImageGrid. Clicking opens the Lightbox over the page; "Auswählen" selects several for tags and **Zugriff regeln** (AccessPopover).
- **On pages:** Orte and Abenteuer get an ImageWidget in the side column (12 thumbnails and a link to the gallery); persons a **Bilder** tab; notes a thumbnail strip. Empty widgets are invisible to players.
- **Choosing** a portrait, a Titelbild or a combat map always uses the ImagePicker in the right panel.

### Rules

- **Regeln** under Werkzeuge: the RuleBrowser. Rules belong to a game system, and every member of a campaign may add and edit them; there is no "custom" flag.
- Counts of who has a rule respect access: the GM sees all, players only characters whose values they may see.

### Music

- Spotify links in rich text become SpotifyChips. Only a GM who connected Spotify (Einstellungen › Spotify) gets playable chips; everyone else sees labels. Errors use Toasts.

### Phones and tablets

- See MobileShell. Quests, achievements, rules, projects and notes work on phones as single-column versions of the desktop pages; the character is always chosen with a select, never pills.

### Tools: sessions, notes, inventory, projects, achievements

- **Sessions:** the next session as a card on top (date, item counts, Ablauf öffnen, Session starten), then every past session as a SessionRow.
- **Notizen:** category chips with counts, one section per category, NoteCards in two columns, edited in place. Zitat notes use the quote card.
- **Inventar:** InventoryBlocks in three columns, one per carrier.
- **Projekte:** ProjectCards in two columns; finished ones the same, hidden behind "Abgeschlossene zeigen".
- **Achievements:** AchievementCards in three columns, newest first, filter by character.

### Settings and login

- **Einstellungen** opens from the account menu (… beside the user's name at the bottom of the nav), not from the nav. SettingsRows grouped in widgets: **Konto** for everyone (name, e-mail, password, campaigns; Abmelden in the header), **Kampagne** (name, address, game system, theme, Google-Tabelle) and **Mitglieder** (MemberTable) for the GM only. Campaign values shown on the Übersicht (date, ship, captain, crew, AP) are edited there, not here.
- **No mail:** the app sends no e-mail. The GM creates members and sets their passwords; players change their own password but not their e-mail.
- **Anmeldung:** one glass pane with the four ornaments, centred on the background, no nav or tool strip. Campaign name in Spectral gold, E-Mail, Passwort, the error above the button, Anmelden, and the line "Passwort vergessen? Die Spielleitung setzt dir ein neues." After login the last campaign opens; the campaign switcher in the nav handles the rest.

### Übersicht (dashboard)

- **Player:** facts line (date, ship, captain, crew), **Deine Charaktere** (CharacterCards for every living player character they own), then **Offene Abenteuer** (only open quests they may see, fully expanded, no ticks or counts) beside **Angepinnt** (PinCards) and **Deine Notizen** (a quick note field with category and access, then their own notes; shown even when empty), then the **Zeitleiste**.
- **GM:** the same page; **Die Gruppe** shows every living player character of the players (small CharacterCards with the player's name), the facts line adds AP and a pencil, and there is no notes block.

## Open questions

- tde5 colours still need mapping onto these tokens.
- The ornaments are hand-drawn placeholders; finer vector art can replace them later at the same size and anchor points.
- Rule data needs cleaning up: categories into a fixed list, check attributes in capitals, near-duplicate Merkmale merged, `is_custom` dropped.
- Conditions have no duration yet; Weiter does not count anything down.
- Wound modifiers: rules.json stores per-wound values; the app multiplies them by the wound level. Liegend and Knieend are penalties with a minus sign, like every other state.
- Pins need a new table (user, person), per campaign. Players have written no notes yet; the notes block on the Übersicht is there to find out whether they will.
- Themes other than Tiefsee (Pergament, Nacht on the settings board) are placeholders.
- No light theme is planned; say so if one is wanted, because every colour pair would need checking again.
