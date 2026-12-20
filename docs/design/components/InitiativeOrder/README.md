# InitiativeOrder

The order of the fight in two forms that share the same data: a list row beside the GM's map and a portrait tile in a strip over the players' map.

- **List row** (`te-inirow`): initiative, portrait, full name, and every energy as a thin bar (`te-mbars`) stacked on the right, 90 px wide. Hovering a bar shows its values.
- **Portrait tile** (`te-tile`): initiative on the top of the portrait, the name on a dark fade over its bottom, all energy bars below. Enemies show the rough state (`te-health`) in place of bars. The player's own characters get the teal frame and a "Du" badge; their tokens on the map get a teal ring.
- Both mark the combatant on turn in gold and fade the ones who are down; both sort by initiative with the down ones last. Clicking opens the combatant in the side panel.
- The GM keeps the list (full names, exact values, any number of rows). The strip is for players: it looks better, but cuts long names and takes the top 170 px of the map.
