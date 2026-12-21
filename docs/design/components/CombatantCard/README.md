# CombatantCard

One card per combatant in the combat view: portrait, initiative, energies as thick bars, conditions with their modifiers, and for enemies the quick attack buttons.

- **Portrait** on the left (118 × 150), with the initiative badge (`te-ini`) clipping its top-left corner. Enemies without an image show their initials on a dark red ground and an `alert` ring; characters get the `ornament` ring.
- **Bars** stack on the right as `te-tbar` (EnergyBar): label and value inside the bar, − / + beside it. The fill colour is the energy's own (`energy-lep`, `energy-aup` …), never tied to the fill level.
- **Conditions** each get a row (`te-state`) listing every modifier, because players need them to know what their values really are. Wound levels multiply the stored per-wound values; dice effects that apply once ("−1W6 je Wunde") are named, not multiplied. With two or more conditions a **Summe** row adds the numeric modifiers. Positional states (Liegend, Knieend) use `te-state--neutral`. All modifiers use a minus sign for penalties.
- **Attacks** (enemies, GM only): AT, PA and TP as `te-value` buttons under the conditions.
- **States of the card:** `--now` (gold frame and the "Am Zug" tag), `--you` (teal frame; the subtitle ends in "Du"), `--down` (faded, portrait in greyscale, a dizzy icon replaces the initiative number; sorts to the end), and a ✓ badge on the initiative (`te-ini__acted`) once the combatant has acted this round.
- **Rights:** the GM gets − / + on every bar, the menu, "+ Zustand" and the attack buttons. A player gets − / + only on their own characters, sees other characters' bars read-only and sees enemies only as a rough state (`te-health`: kaum verletzt, verletzt, schwer verletzt, kritisch, kampfunfähig) instead of bars.
