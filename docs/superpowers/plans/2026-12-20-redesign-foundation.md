# Redesign 1: Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Tokens with per-campaign themes, an 18 px rem root, em breakpoints, self-hosted fonts, the global look and the new `te-*` buttons and fields, with old pages unchanged in size.

**Architecture:** A Node script generates SCSS custom-property files from `docs/design/tokens.json`. Global SCSS under `src/scss/base/` and `src/scss/ui/` adds the new look next to the old styles, which keep working. A dev-only route shows every control for comparison with the design.

**Tech Stack:** Angular 22 (esbuild builder), SCSS, Node 24 (`node:test`, type stripping) / `tsx` for scripts, `@fontsource`.

**Spec:** `docs/superpowers/specs/2026-12-20-redesign-foundation-design.md` (issue #107; design reference `docs/design/`)

## Global Constraints

- Work on branch `redesign`; the PR goes into `redesign`, never `development`.
- Every colour in new code comes from a token (`var(--…)` or `color-mix()` on tokens); no hex/rgba literals in `src/scss/base/` or `src/scss/ui/`.
- New code uses rem; old code has no rem left (old 10 px basis converted to px ×10).
- Breakpoints: tablet edge `43.75em` (700 px), desktop edge `68.75em` (1100 px).
- Theme map: design theme `das-achte` → tenant `the-eighth`; `tde5` → `tde5`. Theme files scoped to `body.<tenant>`.
- A theme may change only tokens whose usage note starts with `Theme:`.
- No Tailwind or any CSS framework / utility-class library.
- `.btn*`, `forms.scss`, `top-bar-filter` and the tenant variable files stay working.
- LF line endings. Before the PR: `npx tsc --noEmit -p tsconfig.app.json`, `ng test --watch=false --browsers=ChromeHeadless`, `ng build`.

## Review Focus

- **The `tde5` tenant**: builds, gets its green accent and no ornament hairline; a test in Task 1 asserts the generated `tde5` theme values.
- **A rem hidden in a `calc()`, shorthand or negative value** (`-0.5rem`, `calc(100% - 5rem)`): must convert too; Task 2's check is a regex over every `rem` token, not just `: Nrem;`.
- **The generated files drifting from `tokens.json`** after a design update: Task 1 adds `npm run tokens -- --check`, which fails when the committed output differs.
- **Global cursor / focus rules hitting old pages**: intended, but the focus ring must not appear on mouse click; Task 5 uses `:focus-visible`.
- **Production build containing the preview route**: Task 7 asserts `devRoutes(true)` is empty and checks the production bundle for the preview chunk.

---

### Task 1: Token generator and generated token files

**Files:**
- Create: `scripts/generate-tokens.lib.ts`, `scripts/generate-tokens.lib.test.ts`, `scripts/generate-tokens.ts`
- Create (generated): `src/scss/tokens/_shared.scss`, `src/scss/tokens/themes/_the-eighth.scss`, `src/scss/tokens/themes/_tde5.scss`
- Modify: `package.json` (scripts), `src/scss/styles.scss` (imports)

**Interfaces:**
- Produces: `generateTokens(json: TokensJson): { shared: string; themes: Record<string, string> }` (keys are tenant names) and `THEME_MAP = { 'das-achte': 'the-eighth', tde5: 'tde5' }`; throws `Error` naming the token when a non-`Theme:` token differs between themes.
- Produces: custom properties every later task uses: colours (`--ground`, `--bg-top`, `--bg-light`, `--bg-light-soft`, `--bg-scrim`, `--glass`, `--glass-item`, `--glass-edge`, `--ornament-light`, `--ornament`, `--ornament-deep`, `--ornament-hair`, `--surface*`, `--line`, `--line-control`, `--ink`, `--ink-soft`, `--ink-muted`, `--accent`, `--accent-ink`, `--accent-tint`, `--teal`, `--teal-deep`, `--alert`, `--alert-ink`, `--alert-tint`, `--type-*`, `--energy-*`), `--space-1…7`, `--radius-sm|md|lg|pill`, `--base-default`, `--touch-min`, `--rail-width`, `--panel-width`, `--toolstrip-width`, `--measure`, `--edge-width`, `--font-display`, `--font-sans`, `--text-title|page|section|entry|body|small|label` (font shorthands).

- [ ] **Step 1: Write the failing tests** in `scripts/generate-tokens.lib.test.ts` (style of `convert-dates.lib.test.ts`, reading the real `docs/design/tokens.json`):
  - `shared` contains `--ground: #020408;`, `--space-4: 1rem;`, `--radius-md: 8px;`, `--font-sans: "Inter", system-ui, sans-serif;`, `--text-body: 400 1rem/1.5 var(--font-sans);`, and starts with a comment containing `npm run tokens`.
  - `themes['tde5']` contains `body.tde5 {`, `--accent: #72a67f;`, `--ornament-hair: rgba(0, 0, 0, 0);` and does **not** contain `--ink:`.
  - `themes['the-eighth']` contains `body.the-eighth {` and `--accent: #e3cc5a;`.
  - A copy of the JSON where `ink` differs between themes throws with a message containing `ink`.
  - A theme id missing from `THEME_MAP` throws.
- [ ] **Step 2:** Run `node --test scripts/generate-tokens.lib.test.ts` — expect FAIL (module not found).
- [ ] **Step 3: Implement** `generateTokens` in `scripts/generate-tokens.lib.ts`. Colour tokens: base value = the `das-achte` value, emitted in `:root` of `shared`; each theme file lists only `Theme:` tokens (all of them, so a theme file is complete on its own). A token value that is an object of per-theme values but not marked `Theme:` must be equal across themes, else throw. Spacing, radius, size, families and type styles go into `shared` (`--text-<name>: <weight> <size>/<lineHeight> var(--font-<family>)`). Emit SCSS-safe output (plain CSS custom properties).
- [ ] **Step 4:** Implement `scripts/generate-tokens.ts`: reads `docs/design/tokens.json`, writes the three files; with `--check` writes nothing and exits 1 listing files whose content differs. Add `"tokens": "tsx scripts/generate-tokens.ts"` to `package.json`.
- [ ] **Step 5:** Run `node --test scripts/generate-tokens.lib.test.ts` (PASS), `npm run tokens`, then `npm run tokens -- --check` (exit 0).
- [ ] **Step 6:** In `src/scss/styles.scss`, after the existing imports: `@import "./tokens/shared"; @import "./tokens/themes/the-eighth"; @import "./tokens/themes/tde5";`. Run `ng build` — expect success.
- [ ] **Step 7: Commit** — `git add scripts/generate-tokens* src/scss/tokens package.json src/scss/styles.scss && git commit -m "Generate design tokens and campaign themes from tokens.json"`

### Task 2: 18 px root, old rem values to px

**Files:**
- Modify: `src/scss/styles.scss` (`html` font-size), every `src/**/*.scss` containing `rem` outside `src/scss/tokens/` (27 files, incl. `src/scss/the-eighth.scss`, `src/scss/tde5.scss`, `src/scss/forms.scss`)

**Interfaces:**
- Consumes: `--base-default` (Task 1).

- [ ] **Step 1:** List the targets: `grep -rnoE -- "-?[0-9]*\.?[0-9]+rem\b" src --include=*.scss | grep -v src/scss/tokens/` — note the count (≈93).
- [ ] **Step 2:** Replace each `<n>rem` with `<n×10>px` (e.g. `1.6rem` → `16px`, `.5rem` → `5px`, `-0.25rem` → `-2.5px`, `calc(100% - 5rem)` → `calc(100% - 50px)`). Do it by hand or with a one-off script kept out of the repo.
- [ ] **Step 3:** `html { font-size: var(--base-default); }` in `src/scss/styles.scss` (replacing `10px`).
- [ ] **Step 4:** Verify: the grep from Step 1 prints nothing; `ng build` succeeds; `ng test --watch=false --browsers=ChromeHeadless` passes.
- [ ] **Step 5:** Spot-check in the browser (`ng serve`): person page, combat, flow look the same size as on `development`.
- [ ] **Step 6: Commit** — "Set the root font to 18 px and convert old rem values to px"

### Task 3: Breakpoints in em

**Files:**
- Create: `src/scss/_breakpoints.scss`
- Modify: `src/scss/variables.scss` (drop `$break-*`, `@import "./breakpoints";`), the 13 files using `$break-*` (listed by `grep -rln '\$break-' src`)

**Interfaces:**
- Produces: `$bp-tablet: 43.75em; $bp-desktop: 68.75em;` and mixins `@mixin phone` (`max-width: $bp-tablet - 0.01em`), `@mixin tablet` (tablet to below desktop), `@mixin tablet-up` (`min-width: $bp-tablet`), `@mixin desktop` (`min-width: $bp-desktop`). Available wherever `variables.scss` is imported.

- [ ] **Step 1:** Create `_breakpoints.scss` and import it from `variables.scss`; delete the `$break-*` variables.
- [ ] **Step 2:** Replace `@media (min-width: $break-sm)` → `@include tablet-up`; `$break-md` / `$break-xl` → `@include desktop`. Update the comment in `achievement.component.scss` that names `$break-sm`.
- [ ] **Step 3:** Verify: `grep -rn '\$break-' src` prints nothing; `ng build` succeeds.
- [ ] **Step 4: Commit** — "Replace px breakpoints with em mixins (700 / 1100 px)"

### Task 4: Self-hosted fonts

**Files:**
- Modify: `package.json`, `package-lock.json`, `angular.json` (both `styles` arrays: build and test), `src/index.html`, `src/scss/the-eighth.scss`, `src/scss/tde5.scss`

- [ ] **Step 1:** `npm install @fontsource/inter @fontsource/spectral`.
- [ ] **Step 2:** Add to both `styles` arrays in `angular.json`, before `src/scss/styles.scss`: `node_modules/@fontsource/inter/400.css`, `…/inter/600.css`, `…/inter/700.css`, `node_modules/@fontsource/spectral/600.css`.
- [ ] **Step 3:** Remove the Google Fonts `<link>` (and any `preconnect` to googleapis/gstatic) from `src/index.html`. Set `--base-body-font-family: var(--font-sans);` in both tenant files.
- [ ] **Step 4:** Verify: `ng build`; `grep -rl "fonts.googleapis" dist/ src/` prints nothing; `ls dist/**/media/*inter*` (or the build's font output) shows woff2 files.
- [ ] **Step 5: Commit** — "Self-host Inter and Spectral, drop Google Fonts"

### Task 5: Global look: background, glass pane, type, cursor, focus

**Files:**
- Create: `src/scss/base/_background.scss`, `src/scss/base/_glass.scss`, `src/scss/base/_type.scss`, `src/scss/base/_interaction.scss`, `src/assets/ornaments/corner.svg`, `src/assets/ornaments/crest.svg` (copied from `docs/design/assets/Ornaments/`)
- Modify: `src/scss/styles.scss` (import the base files after the tokens), `src/scss/mixins.scss` or `_glass.scss` (mixin lives in `_glass.scss`, imported by `variables.scss` so components can `@include` it)

**Interfaces:**
- Produces: `@mixin glass-pane($ornament: true)` — `glass` fill, 1 px `glass-edge` left and right, deep shadow, `position: relative`, and when `$ornament`: four corner ornaments, top crest, bottom crest at `scale(.7, -.7)`, `ornament-hair` lines, placed per `docs/design/assets/Ornaments/README.md` (corner at `top: -10px; left: -12px`, mirrored by transforms; crest centred, `top: -24px`). The mixin is used by step 2; it needs no class of its own. Ornament elements are pseudo-elements/background layers, not extra markup, unless the anchors cannot be met that way — then document the required child markup in a comment at the mixin.
- Produces: classes `te-title`, `te-page`, `te-section`, `te-entry`, `te-body`, `te-small`, `te-label` (`font: var(--text-…)`; `te-label` adds `text-transform: uppercase; letter-spacing: .08em`).

- [ ] **Step 1:** `_background.scss`: `body` background = radial `bg-light` spots (2–3, 600–900 px, transparent from 72 %) + `bg-light-soft` spot near the top + linear `bg-top` → `ground`, `background-attachment: fixed`. A theme image, when a theme sets `--bg-image`, sits between gradient and spots under `bg-scrim` (no theme sets one yet; keep the hook).
- [ ] **Step 2:** `_glass.scss` mixin as above; ornament colour via the SVGs' own gradient for now (recolouring to the theme tokens comes when a second ornament set exists — note this in a comment).
- [ ] **Step 3:** `_type.scss` classes.
- [ ] **Step 4:** `_interaction.scss`: `cursor: pointer` on `button, a[href], select, summary, label[for], input[type=checkbox], input[type=radio], input[type=range], input[type=file], [role=button], [role=tab], [aria-pressed]`; `cursor: text` on text inputs, `textarea`, `[contenteditable]`; `cursor: not-allowed` on `:disabled, [aria-disabled=true]`. Focus ring `:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }`.
- [ ] **Step 5:** Verify: `ng build`; in the browser the app shows the void background with light spots (`the-eighth`), old pages otherwise intact; Tab shows the gold ring, mouse click does not.
- [ ] **Step 6: Commit** — "Add the void background, glass pane mixin, type classes, cursor and focus rules"

### Task 6: Buttons, fields, checkbox, switch, token field

**Files:**
- Create: `src/scss/ui/_buttons.scss`, `src/scss/ui/_fields.scss`, `src/scss/ui/_checkbox.scss`
- Modify: `src/scss/styles.scss` (import `ui/*`)

**Interfaces:**
- Produces global classes (port from `docs/design/components/bundle.css` sections "Buttons", "Form fields", and the checkbox, switch and TokenField styles; behaviour per `docs/design/components/{Button,FormField,TokenField}/README.md`): `te-btn`, `te-btn--primary`, `te-btn--secondary`, `te-btn--ghost`, `te-btn--sm`, `te-icon`, `te-icon--info`, `te-value`, `te-step`, `te-add`, `te-chip`, `te-toggle`, `te-tool`, `te-field`, `te-input`, `te-select`, `te-textarea`, `te-error`, `te-switch`, `te-check`, `te-checkbox`, `te-token`, `te-token__tag`. `[aria-pressed=true]` is the "on" state of chip, toggle, tool.

- [ ] **Step 1:** Port the CSS. Replace every colour literal with a token or `color-mix(in srgb, var(--accent) 16%, transparent)`-style mixes; replace `var(--x, fallback)` with `var(--x)` (tokens are always loaded). Sizes per the READMEs: full buttons `min-height: var(--touch-min)`, compact/icon 32 px, controls 40 px, checkbox 20 px with 5 px radius.
- [ ] **Step 2:** Verify no literals: `grep -nE "#[0-9a-fA-F]{3,8}\b|rgba?\(" src/scss/ui src/scss/base` prints nothing.
- [ ] **Step 3:** `ng build` succeeds.
- [ ] **Step 4: Commit** — "Add te-* buttons, fields, checkbox, switch and token field styles"

### Task 7: Dev-only preview page `/dev/ui`

**Files:**
- Create: `src/app/dev/dev-routes.ts`, `src/app/dev/dev-routes.spec.ts`, `src/app/dev/ui-preview/ui-preview.component.{ts,html,scss,spec.ts}` (standalone component)
- Modify: `src/app/app-routing.module.ts`

**Interfaces:**
- Produces: `devRoutes(production: boolean): Routes` — `[]` when `production`, else `[{ path: 'dev/ui', loadComponent: () => import('./ui-preview/ui-preview.component').then(m => m.UiPreviewComponent) }]`. Spread into `routes` **before** the `**` route, using `environment.production`.

- [ ] **Step 1: Write failing specs:** `devRoutes(true)` equals `[]`; `devRoutes(false)` has one route with path `dev/ui`. `UiPreviewComponent` renders at least one element for each of `.te-btn--primary`, `.te-btn--secondary`, `.te-btn--ghost`, `.te-btn--sm`, `.te-icon`, `.te-value`, `.te-step`, `.te-add`, `.te-chip[aria-pressed=true]`, `.te-toggle`, `.te-tool`, `.te-input`, `.te-select`, `.te-textarea`, `.te-error`, `.te-switch`, `.te-check`, `.te-token`, and every `te-<type>` class; every `.te-icon` has an `aria-label`.
- [ ] **Step 2:** Run `ng test --watch=false --browsers=ChromeHeadless --include='src/app/dev/**/*.spec.ts'` — FAIL.
- [ ] **Step 3:** Implement. The page mirrors `docs/design/components/Button/preview.html` (kinds, states incl. disabled, icon + text), then fields (with label, error), checkbox (off, on, indeterminate, disabled), switch, a static token field, the type scale. German labels as in the design (Speichern, Abbrechen, Alle einklappen, + Neue Info). Not behind `AuthGuardService`.
- [ ] **Step 4:** Run the specs — PASS.
- [ ] **Step 5:** `ng build` (production) and confirm no `ui-preview` chunk: `grep -rl "te-btn--primary" dist/**/*.js` prints nothing (the class appears only in the preview template).
- [ ] **Step 6:** In the browser, compare `/dev/ui` side by side with `docs/design/components/Button/preview.html` and `FormField/preview.html`; fix differences.
- [ ] **Step 7: Commit** — "Add a dev-only preview page for the te-* controls"

### Task 8: Docs and final checks

**Files:**
- Modify: `CLAUDE.md` (Styling: tokens in `src/scss/tokens/` generated by `npm run tokens`, never edited by hand; `npm run tokens -- --check`; base/ui folders; breakpoint mixins; fonts self-hosted; `/dev/ui`), `.claude/skills/UX-DESIGN-GUIDE.md` (breakpoint mixin names, transition note: `te-*` classes now exist)

- [ ] **Step 1:** Update the docs.
- [ ] **Step 2:** Run `npx tsc --noEmit -p tsconfig.app.json`, `ng test --watch=false --browsers=ChromeHeadless`, `ng build`, `node --test scripts/generate-tokens.lib.test.ts`, `npm run tokens -- --check` — all pass.
- [ ] **Step 3:** Browser spot-check with `NG_APP_TENANT=the-eighth`: people, combat, flow at the old size, Inter, void background; network panel shows no request to fonts.googleapis.com.
- [ ] **Step 4: Commit** — "Document the redesign foundation"; open the PR into `redesign` (Closes #107).
