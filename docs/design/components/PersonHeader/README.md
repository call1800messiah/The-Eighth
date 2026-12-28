# PersonHeader

The top of a person page: the round portrait, then path, name, title, tags, facts and achievement medals; the EnergyBar strip and the Tabs follow below.

- **Portrait** (`te-person__pic`): a 200 px circle, no frame. It is a button: clicking opens the image in the Lightbox (with the pencil beside it, the ImagePicker). Hover: a 2 px gold ring and the picture a touch brighter.
- **Name** in Spectral, the title below it in `ink-soft`, then tags and facts (Rasse, Kultur, Geboren, Größe, AP).
- **Achievements** (`te-medals`): one round medal per achievement, in full (never "+n more"). Each is a link to the achievement; the name is the `title`. Hover: gold ring, the cup brightens and lifts by 1 px.
- On phones the portrait goes full width at 3:4 with name and title below it (MobileShell).
