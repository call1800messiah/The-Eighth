# Redesign 7: Places, quests and images

Issue #118. Part of the UI redesign (branch `redesign`).

## Intent

Places nest deeply (Myranor › Das Meer der schwimmenden Inseln › Nequaria › Hafen) and quests have sub-quests, but the old lists showed cards that lost this structure. Images opened by leaving the page. This step gives places, quests and the gallery their redesigned pages.

## Goals

- One tree for places and quests, correct at any depth, with a filter that shows hits with their path.
- Place and quest pages with the shared page header, info widgets on the left and what belongs to the entity on the right.
- Images open over the current page.
- A player account shows no quest counts anywhere.

## Non-goals

- No migration, and no change to who may read or write what.
- The enemy page keeps the old image strip.
- No deleting of places or quests in the app, as before.

## Decisions

| Question | Decision |
|---|---|
| How do done quests look? | Faded, without a label or strike-through. The issue says struck through; the boards and the design system only fade them, and they are the newer source. |
| Are done quests listed? | Hidden until "Erledigte zeigen", remembered on the device. A done quest with something open beneath it stays, as the path to that. |
| Who creates quests? | "Neues Abenteuer" and "Teilabenteuer hinzufügen" are for GMs, as on the boards. Players could open the form before. |
| Who marks quests done? | GMs, in the list and on the page. The edit form no longer has the field, so an owner's save cannot change it. UI only: players are not treated as attackers. |
| What is "Beteiligt"? | Everything the quest's description and visible entries mention, each once, without the quest itself. |
| What does a player see of "Personen hier"? | Only people whose location they may know, with the name and title they may see. |
| What if the parent is hidden? | The item stands at the top level. The edit form keeps the hidden parent and says so. |
| Where does an image open? | In the lightbox over the page, stepping through that page's images. |

## Design

**Tree.** `buildTree()` turns a flat list with parents into `TreeNode`s; `placeNodes()` and `questNodes()` add type, thumbnail, counts and search texts. `filterTree()` uses the query language of the other lists (AND, `|`, `-word`, quotes), ignoring accents. A hit keeps everything beneath it, unless the query excludes something.

**Pages.** `ui-page-header` with path, type, actions and (places) facts; editing replaces the header in place. Two columns from 52 rem of page width, by container query, so the docked panel is taken into account; below that the side column follows the main one.

**Images.** `ui-image-widget` loads all images of the entity, shows 12 and opens `LightboxComponent`, which is standalone now. On phones the lightbox puts the details under the image and turns pages on a swipe. The picker groups images already tagged with the entity before all others and can remove the current one.

**Gallery.** Filter block, justified grid, and a gold bar while selecting that tags, untags and sets access.

## Single-campaign assumption

The lists show every place and quest the viewer can see. Multi-campaign support must scope both queries, the parent choices and the gallery search by campaign.
