# PageHeader

The top of a place (and, without the image, a quest): the entity's image with its path and name, then one line of facts.

- **Image** across the main column, 220 px high, gilded hairline. The name sits in Spectral on a dark fade at the bottom; the path to the top-level place ("Myranor › Das Meer der schwimmenden Inseln") sits above it as links, so "Teil von" becomes clickable navigation.
- On the right of the name: the type (`te-kind`; `te-kind--quest` in violet for quests), access, edit and the menu.
- **Facts** (`te-facts`) in one line: for places Einwohner, Teil von, Enthält; for quests the description as an italic lead line and, for the GM only, the progress over the direct sub-quests.
- **Below:** info entries on the left as InfoWidgets (always shown in full, never cut off; empty categories are not shown to anyone, an "Eintrag hinzufügen" button picks the category); on the right the side widgets: **Personen hier** (`te-people`, two columns), **Bilder** (from the gallery, tagged with the entity), **Erwähnt in** (backlinks), and for quests the sub-quest tree (TreeList) and **Beteiligt**.
