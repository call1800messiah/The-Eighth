# FormField

Labels sit above their control in `ink-muted`; controls are 40 px high with a `line-control` border on a dark well.

- `te-input`, `te-select`, `te-textarea` share one look. Focus is the gold outline. Text entry keeps the text cursor; a select shows the pointer.
- `te-error` sits directly above the button it belongs to, in `alert-ink`, with `role="alert"`.
- `te-switch` is for yes/no settings that take effect at once (the visibility flags of a member). Off is grey, on is teal. Use a checkbox for filters and lists of choices ("Erledigte zeigen", "Wer darf das sehen?").
- Forms save with a primary button; there are no auto-saving text fields.

## Checkbox

The native checkbox is replaced: a 20 px square with 5 px corners, a `line-control` border on the dark well, gold fill with a dark tick when on.

- `te-check` on the label (label and box are one click target, 10 px apart, 36 px high); or `te-checkbox` on a bare input.
- **States:** hover gilds the border with a faint glow; on = gold with tick; indeterminate = gold with a dash (a parent whose children are partly chosen); focus = gold outline; disabled = faded, not-allowed cursor.
- **Gold, not teal:** a checkbox is a choice the user makes. Teal stays for status: the GM's quest ticks keep the same shape but fill teal, because they mark "done", and switches turn teal because they mean "on for this member".
- Bulk selection of images uses the round gold mark on the tile instead; it sits on top of a picture, where a square box would read as part of it.
