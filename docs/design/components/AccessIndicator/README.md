# AccessIndicator

Shows who can see one item (an info entry, a note) and opens the access dialog when tapped; no text label.

- Three states, told apart by **icon and colour**: lock on `alert-tint` / `alert-ink` = creator only (and the GM); people on a faint accent = creator and some players; eye on faint `teal` = everyone.
- The tooltip and `aria-label` name the state; for "some" the tooltip lists the names.
- Tapping opens the dialog with one checkbox per player and **Allen Zugriff geben**.
- One indicator per item, at the right end of the item's row. Never one for a whole section: access is granted per entry so entries can be revealed one by one.
- **Hover:** a 2 px ring in the indicator's own colour and a slightly brighter icon; clicking opens the access popover.
