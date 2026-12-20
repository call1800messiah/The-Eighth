# Ornaments

Das Achte's ornament set: gilded floral line ornaments for the glass panes. Other themes bring their own set with the same sizes and anchor points, or none. The files carry their own gilt gradient; in the app, recolour them with the theme's `ornament-light`, `ornament` and `ornament-deep`. Both are drawn for the top-left / top edge and mirrored with CSS transforms for the other positions.

- `corner.svg` (90 × 80): a tendril that runs along the top edge, curls outside the corner and grips down the side. The pane's corner sits at (12, 10) in the drawing, so position it at `top: -10px; left: -12px`. Mirror with `scaleX(-1)` (top right), `scaleY(-1)` (bottom left), `scale(-1, -1)` (bottom right).
- `crest.svg` (200 × 40): symmetrical scrolls with a central bud. Centre it on the top edge with its middle line on the edge (`top: -24px`); on the bottom edge use `scale(.7, -.7)`.

These are hand-drawn placeholders for the first build: replace them with finer vector art later, keeping the same sizes and anchor points.
