# EnergyBar

An attribute with the bar display style: name, current / max, steppers and a thin track.

- The fill colour is fixed per type (`energy-lep`, `energy-aup`, `energy-asp`, `energy-kap`, `energy-erp`) and never changes with the fill level.
- Above max: the bar is full and `energy-over` lies over it from the right, as wide as the excess. Below zero: `energy-under` comes in from the left. Both at 75 % opacity.
- − / + change the current value by one (permission `editHitPoints`).
- Tapping the number opens quick entry: "−7" subtracts, "+3" adds, a plain "12" sets; the result is shown before saving; buttons **Abbrechen** and **Speichern**, Enter and Esc work as shortcuts.
- The strip's pencil (permission `editStats`) turns each bar into a row with current, max and ×, plus **+ Energie hinzufügen** listing the bar attributes the character does not have yet.
- On the person page the bars sit in one row above the tabs; in the character panel they stack.
