# TreeList

The list for anything nested: places and quests. Every top-level entry is a block; children indent under a gold guide line, to any depth.

- **Order:** alphabetical at every level. Blocks run in two columns on wide screens (`te-tree`), one on narrow ones (`te-tree--one`); the columns read top to bottom, left column first.
- **Row:** open / close chevron (empty space for a leaf, so names line up), for places a thumbnail or a map icon, the name as a link, the type, and on the right what lies beneath ("5 Orte", or for quests a progress bar and "3 von 4"). The top level uses Spectral.
- "Alle aufklappen" / "Alle zuklappen" sit above the tree. Filtering shows the hits with their path.
- **Quests:** done quests keep exactly the style of open ones and are only faded (55 % opacity), with no strike-through, no smaller type and no extra label (a quest is only open or done). The GM gets a tick per row and the progress meta. **Players see neither ticks nor progress or counts**, because they may not see every sub-quest and a count would give hidden ones away. They see only the quests they have access to.
- **Access:** GMs get the AccessIndicator at the right end of every row, except on drafts. Players do not see it.
- The current entry, when the tree sits next to an open page, gets `te-tree__row--current`.
