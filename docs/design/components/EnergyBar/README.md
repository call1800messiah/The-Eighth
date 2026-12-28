# EnergyBar

Every energy (LeP, AuP, AsP, KaP, ErP) is shown as the same thick bar, `te-tbar`, wherever it appears: person page, character panel, combat cards, character cards on the Übersicht, phones and tablets.

- **Bar:** 30 px high, the name on the left and current / max on the right inside the bar, − / + beside it (30 px; 36 px on touch screens). The fill colour is fixed per type (`energy-lep`, `energy-aup`, `energy-asp`, `energy-kap`, `energy-erp`) and never changes with the fill level.
- **Above max:** the bar is full and `energy-over` lies over it from the right, as wide as the excess. **Below zero:** `energy-under` comes in from the left. Both at 75 % opacity.
- **Layout:** `te-tbars` puts them side by side (person page: one row above the tabs); `te-tbars--stack` stacks them (character panel, cards).
- − / + change the current value by one (permission `editHitPoints`). Without that permission the bar is read-only, with no steppers.
- Tapping the bar opens quick entry: "−7" subtracts, "+3" adds, a plain "12" sets; the result is shown before saving; buttons **Abbrechen** and **Speichern**, Enter and Esc work as shortcuts.
- The strip's pencil (permission `editStats`) turns each bar into a row with current, max and ×, plus **+ Energie hinzufügen** listing the bar attributes the character does not have yet.
- There is no thin variant any more: the same values look the same everywhere.
- **Hover:** the bar gets a gold hairline and its fill brightens, showing that a click opens quick entry.
