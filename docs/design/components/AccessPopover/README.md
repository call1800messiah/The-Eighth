# AccessPopover

Access for several items at once: opened by **Zugriff regeln** in the gallery's selection bar, anchored under the button.

- One row per member: checkbox, Avatar, name, and how many of the selected items that person can see.
- **Tri-state:** tick when they see all, dash (`indeterminate`, `aria-checked="mixed"`) when they see some ("1 von 3"), empty for none. A dash stays as it is unless clicked; a click gives or takes access on every selected item.
- The GM row is ticked and disabled: the GM always sees everything. Claude is never listed; agents get what their role allows, not access through sharing.
- Whoever uploaded an item keeps access to it, as today (owner and GM have access through the database rules, not through `document_access`).
- "Allen geben" and "Niemandem" set every row at once. Übernehmen writes one change for all items; Abbrechen or Esc discards.
- Single items keep the AccessIndicator and the existing edit-access popover.
