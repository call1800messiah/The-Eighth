# UX Design Guide

How the UI of the-eighth looks and behaves. This is the redesign (milestone "UI redesign", branch `redesign`); every new or converted page follows it.

**Sources, in order of authority:**

1. `docs/design/README.md`: the design system (principles, colour, type, themes, layout and every screen's pattern). Read it before designing or building a page.
2. `docs/design/components/<Name>/README.md` and `preview.html`: one component each (Button, FormField, CombatantCard, …). `docs/design/components/bundle.css` is their reference CSS: read it, never import it.
3. `docs/design/tokens.json` / `tokens.css` and `docs/design/api/tokens.md`: every token with its value per theme.
4. The boards: the canvas "the-eighth — UI directions" on claude.ai (https://claude.ai/artifact/DTfAvjnTX2tkn9kW6K7oYL), one board per screen. They are not in git (about 400 MB); a local copy may sit in `docs/design/boards/`, one PNG per board named after its title (e.g. `Person · Werte (Katun).png`).

Where this guide and the design README disagree, the issue of the step you are working on decides, then this guide. Known differences: fonts are self-hosted (`@fontsource`), not loaded from Google Fonts; the design's theme `das-achte` is the tenant `the-eighth`.

---

## Layout and screen sizes

**Laptop and tablet first, plus a phone layout.** The app is used at the table on laptops and tablets; design for those first, then make the phone version work. Phones are a real layout (see `components/MobileShell/README.md`), not an afterthought.

| | width | shell |
| --- | --- | --- |
| Desktop | above 1100 px | nav rail · main view · right panel · tool strip |
| Tablet | 700–1100 px | top bar with tool buttons; the right panel overlays the main view as a side sheet (430 px) |
| Phone | below 700 px | top bar, tab bar (Übersicht, Kampf, Personen, Held, Mehr), bottom sheets |

- Breakpoints are written in **em** (`43.75em`, `68.75em`), tied to the browser default, so the user's text size does not switch layouts. Use the mixins from `src/scss/_breakpoints.scss` (through `variables.scss`): `@include phone`, `tablet`, `tablet-up`, `desktop`; never a bare pixel media query.
- On smaller screens side columns move under the main column and two-column blocks become one. Every target is at least 40 px on phones (44 px `touch-min` for full buttons).
- Don't hardcode widths or heights of content; use grid/flex and the size tokens (`rail-width`, `panel-width`, `toolstrip-width`, `measure`).

## Styling is our own SCSS

**No CSS frameworks or utility-class libraries**: no Tailwind, Bootstrap, UnoCSS, Angular Material styles or anything like them, not even for one page or a prototype. Styling is semantic classes (the `te-*` set and component classes) in our own SCSS, fed by the design tokens. If something seems to need a framework, ask first.

## The shell

The frame is `AppShellComponent` (one template, arranged per breakpoint): nav rail, main pane, right panel, tool strip on desktop; top bar and sheets below 1100 px; tabs on phones. A page renders inside the main pane and must not add its own frame, nav or tool buttons. Lookups and tools open in the right panel through `PanelService`; old edit forms still open there through `PopoverService`. Icons are `<app-icon name="…">` (Lucide, `shared/icon/icons.ts`; add an icon by copying its SVG children there).

## Building blocks

Pages are assembled from the shared redesign components in `src/app/shared/ui/` (`ui-avatar`, `ui-access`, `ui-page-header`, `ui-tree`, `ui-timeline`, `ui-image-grid`, `ui-image-widget`, `ui-info-widget`, `ui-info-add`, `ui-access-popover`, `ui-image-picker`, `ui-energy-bar`, `ui-energy-strip`, `ui-value-button`, `ui-stepper`, `ui-rule-row`, `ui-roll-modifier`, `ui-last-roll`, `ui-values`, `ui-entity-view`, `ui-filter-chips`, `ui-token-field`). Use them before building anything page-specific; if one is missing a variant, extend it rather than copy it. `/dev/ui` shows each with sample data.

## Tokens, not values

- **Tokens** are generated into `src/scss/tokens/` by `npm run tokens` from `docs/design/tokens.json`; never edit them by hand. A partial-strength colour is `tint(accent, 16%)` (`src/scss/ui/_mix.scss`, a `color-mix()` on the token), never an rgba literal.
- **Every colour, space, radius and size comes from a token** (`var(--accent)`, `var(--space-4)`, `var(--radius-md)`). No hex values, no `rgba()` literals, no variables from the old tenant files (`src/scss/the-eighth.scss`, `tde5.scss`) in new code.
- **Type and spacing are rem.** The root size is the user's text size (16 or 18 px, default 18). Nothing may assume a fixed pixel size for text. Use the type classes `te-title`, `te-page`, `te-section`, `te-entry`, `te-body`, `te-small`, `te-label` (or `font: var(--text-<style>)` in SCSS); prose is capped at `measure`.
- **Themes** (one per campaign: `the-eighth` = Tiefsee, `tde5` = Wald) may change only background colours, background image, accent, glass edge and ornament set. Everything else is shared, so never put type, spacing, layout or status colours in a theme file. The tenant body class switches the theme.
- **Status colours are fixed:** `accent` (gold) = the one primary action, the active entry, on turn; `teal` = you, your own characters, done, in range; `alert` = wounds, penalties, enemies, needs attention. One accent per screen region: if two things carry it, one is wrong. Ornament colours decorate and never carry meaning.
- `line` is decorative only; anything a user operates uses `line-control`.

## Panes and glass

- Content sits on glass panes over the void background. A pane is `@include glass-pane;` (`src/scss/base/_glass.scss`, available through `variables.scss`); it draws the theme's ornament itself, no extra markup. Panes (rail, main view, lookup panel) carry the ornament: four corners, a crest on top, a smaller crest below, a hairline between. **Nothing inside a pane is ornamented**: items, cards and controls are plain `glass-item` with a half-strength `glass-edge` and `radius-md`.
- Content starts 44–46 px below a pane's top edge to clear the ornament. On phones and tablets only the crest under the top bar remains.
- Popovers and devices without glass use the opaque surfaces (`surface-rail` → `surface-active`).

## Buttons

One set of button kinds; pick by what the action weighs, not where it sits. Full table in `components/Button/README.md`.

| Kind | Class | Use for |
| --- | --- | --- |
| Primary | `te-btn te-btn--primary` | the one confirming action of a form or section (Speichern). At most one per form. |
| Secondary | `te-btn te-btn--secondary` | every other full button (Abbrechen, Seite öffnen) |
| Ghost | `te-btn te-btn--ghost` | low-weight actions in lists and headers |
| Compact | add `te-btn--sm` | buttons inside rows and section headers |
| Icon only | `te-icon` | pencil (edit), + (add), × (remove), (i) (rule text); always an `aria-label` |
| Value | `te-value` | a value that rolls when tapped (attributes, talents, AT / PA / TP) |
| Stepper | `te-step` | − / + next to a number |
| Add | `te-add` | "+ Neue Info", "+ Energie hinzufügen" |
| Chip | `te-chip` + `aria-pressed` | filters and toggles in a group |
| Toggle | `te-toggle` + `aria-pressed` | an icon that switches (pin a talent) |
| Tool | `te-tool` + `aria-pressed` | the tool strip only |
| Tab | `te-tab` (+ `te-tab--active` / `aria-current` / `aria-pressed`) | the phone tab bar only |

- A real `<button type="button">` or `<a href>`, never a clickable `div` or `span`.
- Pencil means edit, plus means add, × means remove, (i) means show the rule. Nothing else.
- Labels are short German verbs or nouns. Never "OK", never key names. In a form: Abbrechen (secondary) then Speichern (primary), right-aligned.
- Focus ring: 2 px `accent` outline, 2 px offset, on every kind.
- Component SCSS arranges buttons (flex, gap, width); it never restyles them.

**Transition:** the `te-*` classes live in `src/scss/ui/`; `/dev/ui` (development builds only) shows every one of them. Pages not yet converted keep the old `.btn`, `.btn-icon`, `.btn-text`, `.btn-image` and `forms.scss`; don't mix old and new classes on one page, and convert a page whole.

## Forms

See `components/FormField/README.md`, `TokenField`, `AccessIndicator`.

- **Labels sit above their control**, in `ink-muted`. Controls (`te-input`, `te-select`, `te-textarea`) are 40 px high with a `line-control` border. Every control has a `<label for>`.
- Rich text uses `<app-rich-text-editor>` (see CLAUDE.md, *Rich Text*), styled to match.
- Errors (`te-error`, `role="alert"`) sit directly above the button they belong to.
- **Checkbox** (`te-check` on the label, `te-checkbox` on a bare input) is gold: a choice the user makes. Use it for filters and lists of choices. **Switch** (`te-switch`, teal when on) is for yes/no settings that apply at once.
- Forms save with a primary button; no auto-saving text fields.
- Free tags that a group fills in as they go (Merkmale, image tags) use the TokenField, which warns about near-duplicates.

## Design rules

- **Edit in place.** Each section has a pencil that turns that section into fields where it stands. The right panel is for lookups and tools, never for editing. No popover edit forms for new work.
- **The rail goes somewhere, the panel looks something up.** A nav click changes the main view; search hits and links inside texts open in the right panel so the GM keeps their place.
- **Entries are always shown in full.** No fading, no "show more", no truncated info entries.
- **Empty is invisible.** A category with no entries is shown to nobody, GM included. An "Eintrag hinzufügen" button picks the category instead. Empty widgets are invisible to players.
- **Lists show every entry.** No paging, no "n more" hints. Filters and chips narrow a list instead.
- **Finished looks like open, only hidden.** Finished projects, quests and tasks use the same card or row, faded to about 55 % opacity (never struck through or smaller), and are hidden behind a checkbox ("Abgeschlossene zeigen", "Erledigte zeigen"). **Never tabs, chips or a separate list** for finished items.
- **Pills breathe.** Every pill (badge, chip, tag, status) has at least 8 px horizontal padding on each side.
- **`cursor: pointer` on everything interactive**: buttons, links, selects, checkboxes, radios, ranges, chips, tabs, value buttons, clickable labels. Only text entry (text inputs, textareas, `contenteditable`) shows the text cursor; disabled shows `not-allowed`. Set globally; never override per component.
- **Access per entry.** Every entry that can be shared (an info entry, a note) has its own AccessIndicator at the right end of its row: lock (creator only), people (some players), eye (everyone). Never one indicator for a whole section.
- **Rights decide the controls, not the layout.** Players and GM see the same screens; the GM gets − / +, menus and ticks. Where a number would give away something hidden (enemy LeP, how many sub-quests), players get a rough state or nothing.
- **Choosing a character** is a select or a picker sheet, never a row of pills (people may see more characters than fit).
- **No emoji, anywhere.** Icons are simple 2 px stroke icons at 16–20 px.
- **Show text as written.** Markdown renders as stored; the app never guesses structure from it.

## Copy

- German, short and plain: "In den Ablauf", "Seite öffnen", "Zurück zum Ablauf". Campaign content keeps the GM's own words.
- Labels are nouns in the `label` style (uppercase via CSS, not in the text): Spotlight, Interessen, Erwähnt in.
- Counts and states are terse: "7 Treffer", "eingeklappt".

## Filters

Filters sit at the top of the list they narrow, as chips (`te-chip`) and checkboxes in one block (see the Galerie board). The old Top Bar Filter component stays on pages until they are converted.

## Accessibility

- Semantic HTML (`button`, `a`, `nav`, `main`, `article`), an `aria-label` on every icon-only button, `aria-pressed` on chips, toggles and tools.
- Text on every ground meets 4.5:1 (the ink tokens are chosen for it; don't put text on `line` or tinted fills without checking).
- Everything works by keyboard and shows the focus ring.

---

## Anti-patterns (don't)

- Tailwind or any other CSS framework or utility-class library.
- Hardcoded colours, pixel font sizes, old variables: use tokens and rem.
- Mobile-only thinking: the laptop/tablet layout comes first, the phone layout is designed, not squeezed.
- Restyling a button or field in component SCSS, or a bare `<button>` / `<input>` without the common classes.
- Clickable `div`s and `span`s.
- Tabs, chips or a second list for finished items.
- "Show more", fading, paging.
- Showing empty categories or empty widgets.
- One access setting for a whole section.
- Ornaments inside a pane.
- Inline styles.
- Emoji.
