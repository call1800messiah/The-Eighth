# Redesign: "Probe" on projects, and a rule form that keeps the data clean

Issues #120 and #121. Part of the UI redesign (branch `redesign`).

## Decisions: Probe (#120)

| Question | Decision |
|---|---|
| Who rolls? | The character picked in the Held panel (`HeldService.picked`), or the one it shows while it is open. Before anyone was picked, "Probe" opens Held instead of rolling; the character shown there then counts as picked. |
| Who sees the button? | Whoever may change the project, as "+ TaP*": the points are written at once. It is gone once the requirement has its points, because only a Patzer could still change anything, and disabled until people and rules are loaded. |
| What makes the check harder? | The Schwelle, on top of the shared modifier, which is used up as by any roll. |
| Which skill is it? | The character's talent, spell or liturgy with the row's name, ignoring case and a note in brackets at the end ("Magiekunde (Zauberwerkstatt)"). Nothing else is guessed; a toast says when the character does not have it. |
| What does Meisterlich add? | What the check left, at least 1 (edition 4). |
| What does a Patzer do? | `ProjectService.resetPoints()` sets all requirements of the project to 0. The toast names the points lost, so they can be entered again after a mistake. |

## Decisions: rule form (#121)

| Question | Decision |
|---|---|
| Which attributes can be picked? | Those with `group: "main"` in `rules.json`. Old lower-case values are read as capitals; an unknown stored value stays in the list, so saving never drops it. |
| Which rules have several Merkmale? | Spells and cantrips, separated by commas. The others have one category, which may contain a comma. |
| When is a value a near-duplicate? | Only case, punctuation, a plural ending or one letter differ; the rarer one is flagged. |
| May a new value be typed freely? | Only through "… anlegen". Text left in the field blocks saving and says so. |
| Which Steigerungen? | A* to H in edition 4, A to E in edition 5. |
| Who may delete? | Every member, as they may add and edit any rule, but only a rule nobody has: no person, library enemy or combatant (stat blocks link rules by id). `delete_rule()` (migration 045) checks that in the database, because the caller may not see everyone who has it. |
| What do players learn? | "Wird noch verwendet", without the numbers. |

## Data cleanup

`npm run rules:clean` (server: `run-migrations.sh --rules`) lists every change; `--apply` writes. The merges are the `MERGES` table in `scripts/clean-rules.lib.ts`, only for `the-eighth`. The run ends with the values in use afterwards, to spot what is still double. Not merged, because they may be meant: Sprache, Schrift and "Sprache / Schrift"; Fernkampf (kept apart from Kampftechniken on purpose); the "Element / Technik / Schwierigkeit" spells.

## Single-campaign assumption

Suggestions and the use of a rule cover all rules and people in the database. Multi-campaign support must scope the suggestions by game system, and keep the use across campaigns, since rules are shared per game system.
