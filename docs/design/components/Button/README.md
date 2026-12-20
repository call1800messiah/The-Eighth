# Button

One set of button kinds for the whole app; pick by what the action weighs, not by where it sits.

| Kind | Class | Looks | Use for |
| --- | --- | --- | --- |
| Primary | `te-btn te-btn--primary` | filled `accent`, `accent-ink` text | the one confirming action of a form or section: **Speichern**, **In den Ablauf**. At most one per form. |
| Secondary | `te-btn te-btn--secondary` | outline in `line-control`, no fill | every other full button: **Abbrechen**, **Stammdaten**, **Seite öffnen** |
| Ghost | `te-btn te-btn--ghost` | no fill, no border, `ink-soft` | low-weight actions in lists and headers: **Alle einklappen** |
| Compact | add `te-btn--sm` | 32 px tall | buttons inside rows and section headers; still at least 32 px |
| Icon only | `te-icon` | ghost, 32 px, `ink-muted` | edit (pencil), add (+), remove (×), rule info (`te-icon--info`, round, 22 px). Always an `aria-label`. |
| Icon + text | any button with a leading 16 px icon | as its kind | when the icon helps scanning; the icon goes first, `space-2` gap |
| Value | `te-value` | gold outline, tinted | a value that acts when tapped: talent and attribute values roll, **AT / PA / TP** roll |
| Stepper | `te-step` | 32 px square outline | − / + next to a number (energies, modifier) |
| Add | `te-add` | dashed outline | **+ Neue Info**, **+ Energie hinzufügen** |
| Chip | `te-chip` + `aria-pressed` | pill; filled accent when on | filters and toggles in a group |
| Toggle | `te-toggle` + `aria-pressed` | icon, filled when on | pin a talent |
| Tool | `te-tool` + `aria-pressed` | icon over a short label | the tool strip only (see ToolStrip) |

Rules
- **Every interactive element shows `cursor: pointer`**: buttons, links, selects, checkboxes, radios, ranges, chips, toggles, tabs, tool buttons, value buttons, clickable labels. Only text entry (`input` of a text kind, `textarea`, `contenteditable`) shows the text cursor; disabled elements show `not-allowed`. `bundle.css` sets this globally; never override it per component.
- Pencil means **edit**, nothing else. Plus means **add**. × means **remove**. (i) means **show the rule text**.
- Button labels are verbs or short nouns in German: Speichern, Abbrechen, Bearbeiten, Seite öffnen. Never "OK", never key names like "Enter" or "Esc".
- Order in a form: Abbrechen (secondary) then Speichern (primary), right-aligned.
- Focus ring: 2 px `accent` outline, 2 px offset, on every kind.
- Touch: full buttons are 44 px tall (`touch-min`); compact and icon buttons are 32 px and need 6 px of free space around them.
- Use a real `<button type="button">` or `<a href>`; never a clickable `div` or `span`.
