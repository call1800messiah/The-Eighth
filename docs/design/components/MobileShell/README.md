# MobileShell

How the app runs on phones (below 700 px) and tablets (700 to 1100 px).

- **Top bar** (56 px, sticky): menu, campaign name in Spectral gold, search; on tablets also the tool buttons (Held, Würfeln, Würfe, Sounds, Notizen). Only the crest ornament under it; no corner claws on small screens.
- **Tabs** (64 px, phone only): Übersicht, Kampf, Personen, Held, Mehr. Mehr opens the rest (Orte, Abenteuer, Galerie, Projekte, Notizen, Inventar, Regeln, Achievements, Sessions, Einstellungen).
- **Held:** the character is picked with `te-hsel`, a full-width button that opens a bottom sheet: "Deine Charaktere" first, then "Freigegeben". Never pills: people can see more characters than fit in a row.
- **Sheets:** `te-msheet` slides up from the bottom on phones; `te-msheet--side` is the right panel on tablets (430 px).
- **Content:** side columns move under the main column; two-column blocks become one; bars stay 30 px thick with 36 px − / + buttons; every target at least 40 px. Person pages show the portrait full width at 3:4 with name and title below it.
