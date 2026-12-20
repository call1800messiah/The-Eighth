# Redesign 1: Foundation — design

Issue #107, milestone "UI redesign", branch `redesign`. Depends on step 0 (#106, `docs/design/`).

## Intent

Lay the styling base every later redesign step builds on: tokens with per-campaign themes, rem on a user-settable root, em breakpoints, self-hosted fonts, the global look (void background, glass pane, type, cursor, focus) and the new buttons and fields. Old pages must keep working and keep their size until their own step converts them.

## Goals

- Tokens as CSS custom properties, generated from `docs/design/tokens.json`, one shared file and one theme file per campaign.
- `html` font size 18 px; old pages unchanged in size.
- Breakpoints in em: phone below 700 px, tablet 700–1100 px, desktop above.
- Inter and Spectral self-hosted via `@fontsource`; no request to fonts.googleapis.com.
- Global classes for buttons, fields, checkbox and switch matching the Button, FormField and TokenField components; a dev-only preview page.

## Non-goals

- The app shell (nav rail, panes, tool strip): step 2 (#109). Step 1 provides the pane mixin, not the layout.
- The per-user text size setting (#108). Step 1 hard-codes the 18 px default.
- Converting any old page to the new classes.
- Runtime theme switching (multi-campaign plan); the tenant body class stays the switch.

## Anti-goals

- Old pages growing or shrinking: any rem left on the old 10 px basis is a bug.
- A theme file changing anything but background colours, background image, accent, glass edge and ornament set.
- Hard-coded colours in new code. Tailwind or any CSS framework.

## Approaches

The plan in #107 fixed most of the how; the choices left were:

- **Tokens: generate vs. copy `tokens.css`.** Copying is quicker, but the shipped file uses `[data-theme="das-achte"]` selectors and cannot enforce the theme rule. **Chosen: generate** with a small Node script, which maps `das-achte` → `the-eighth`, scopes themes to the body class and fails on a theme overriding a non-theme token.
- **Old rem values: convert to px vs. wrap old pages in a 10 px scope.** A scope is impossible (rem always refers to `html`). **Chosen: convert** every rem in SCSS to px (×10).
- **Type style classes: global `.title`, `.page`, … as in the design vs. prefixed.** About 20 components already use `.title`, `.page`, `.small`, `.label`. **Chosen: `te-` prefix** (`te-title` … `te-label`), plus `--text-*` shorthand properties for SCSS.

## Design

1. **Token generator** `scripts/generate-tokens.ts` with its logic in `generate-tokens.lib.ts` (tested with `node:test`, like `convert-dates`), run by `npm run tokens` (`--check` fails when the committed output is stale); output committed under `src/scss/tokens/`:
   - `_shared.scss`: `:root { … }` with every non-colour token (space, radius, size, fonts, `--text-*`) and the base value of every colour token (the `das-achte` value).
   - `themes/_the-eighth.scss` and `themes/_tde5.scss`: `body.<tenant> { … }` with the theme's colour values. A token whose usage note starts with "Theme:" may differ per theme; the script exits non-zero if any other token differs between themes. Theme map: `das-achte` → `the-eighth`, `tde5` → `tde5`.
   - Generated header comment: source file and "do not edit, run npm run tokens".
2. **Root font and rem:** `html { font-size: 18px }` (via `--base-default`). Every `<n>rem` in `src/**/*.scss` becomes `<n×10>px`, including the tenant variable files (`--base-body-font-size: 1.6rem` → `16px`). New code uses rem.
3. **Breakpoints:** `src/scss/_breakpoints.scss` with `$bp-tablet: 43.75em` (700 px) and `$bp-desktop: 68.75em` (1100 px) and mixins `phone` (< tablet), `tablet` (tablet–desktop), `tablet-up` (≥ tablet), `desktop` (≥ desktop). `$break-sm` uses move to the tablet edge, `$break-md` and `$break-xl` to the desktop edge; the `$break-*` variables are deleted.
4. **Fonts:** `@fontsource/inter` (400, 600, 700) and `@fontsource/spectral` (600), listed in the `styles` arrays of `angular.json`; Google Fonts `<link>` removed from `index.html`; `--base-body-font-family` in both tenant files becomes `var(--font-sans)`.
5. **Global styles** (`src/scss/base/`):
   - background: gradient `bg-top` → `ground` with two or three `bg-light` / `bg-light-soft` radial spots, optional theme image under `bg-scrim`; on `body`.
   - `glass-pane` mixin: `glass` fill, side `glass-edge`, deep shadow, slots for four corners, top crest, bottom crest at 70 %, `ornament-hair` hairline; ornament SVGs copied to `src/assets/ornaments/`.
   - type classes `te-title`, `te-page`, `te-section`, `te-entry`, `te-body`, `te-small`, `te-label` (label uppercase, 0.08em tracking).
   - cursor rule (pointer on everything interactive, text cursor on text entry, `not-allowed` when disabled) and focus ring (2 px `accent` outline, 2 px offset) globally.
6. **Buttons and fields** (`src/scss/ui/`): `te-btn` (+ `--primary`, `--secondary`, `--ghost`, `--sm`), `te-icon` (+ `--info`), `te-value`, `te-step`, `te-add`, `te-chip`, `te-toggle`, `te-tool`, `te-field`, `te-input`, `te-select`, `te-textarea`, `te-error`, `te-switch`, `te-check` / `te-checkbox`, `te-token` (TokenField look only; behaviour comes with the component in step 3). Ported from `docs/design/components/bundle.css`; literal colours replaced by tokens or `color-mix()` on tokens. Old `.btn*` and `forms.scss` untouched.
7. **Preview page:** `/dev/ui`, a lazy route added only when `!environment.production`, showing every button kind and state, fields, checkbox, switch and the type scale, for comparison with `docs/design/components/Button/preview.html`.

## Constraints

- `development` frozen; PRs into `redesign`. Before the PR: `npx tsc --noEmit -p tsconfig.app.json`, `ng test --watch=false --browsers=ChromeHeadless`, `ng build`.
- `tde5` must build and look as before, apart from fonts and background.
- LF line endings.

## Left to the builder

- Exact light-spot positions and sizes (within the README's 600–900 px, fading by 72 %).
- File split inside `src/scss/base/` and `src/scss/ui/`.
- How the preview route is wired (separate module or standalone component), as long as it is absent from production builds.
- Spot-check of old pages (people, combat, flow) at the new root in the browser.
