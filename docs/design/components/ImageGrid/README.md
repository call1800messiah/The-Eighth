# ImageGrid

The gallery and every list of images (the Bilder tab of a person): a justified grid, as on dev.

- **Layout:** each tile is `flex: r 1 (r × 200px)` with `r` its aspect ratio, so a row fills the width at one shared height. Tiles stop at 400 px high and 80 px wide; a filler after the last tile (`::after`, flex 10000) keeps the last row from stretching. Rows differ in height; that is the price of never cropping.
- **Tile:** the image only. The caption shows on hover and focus. A role pill (Porträt, Banner, Titelbild) sits top left where it applies; an image no player may see gets the crossed eye top right.
- **Selecting:** "Auswählen" turns tiles into toggles (`aria-pressed`) with a round mark top left, gold with a tick when on. The `te-bulk` bar shows the count, add or remove a tag, **Zugriff regeln** (AccessPopover) and Fertig.
- Clicking a tile outside selection opens the Lightbox over the page.
