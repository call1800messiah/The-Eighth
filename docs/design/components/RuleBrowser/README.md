# RuleBrowser

The Regeln page: every addable rule of the campaign's game system (Vorteile, Nachteile, Sonderfertigkeiten, Talente, Zauber, Liturgien).

- Category chips with counts, "Nur was meine Charaktere haben", search. One section per category, rows in three columns (`te-rcols`).
- **Row:** name, the first Merkmal or group muted below, a "Stufen" tag for rules with levels, the check attributes on the right in capitals ("KL·IN·CH").
- Clicking opens the rule in the right panel: category, name, the check as `te-attr` boxes, then the rule's own fields, the rule text, and **Bei** (who has it, with their value).
- **Bei** counts only what the viewer may see: the GM sees all; players only characters whose values they can access.
- **Editing:** every member can add and edit rules (per game system). The form uses selects for the check attributes and a TokenField for Merkmale. Löschen is disabled while anyone has the rule, with the count beside it.
