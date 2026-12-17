# Combat map picker (#101)

Part 3 of the milestone "Global image gallery with tagging". #99 moved fight
maps onto `images` (`combat_maps.image_id`, grid in `image_map_settings`),
so a map can already be stored once; what is missing is a way to reuse it.

## Intent

A GM runs several fights in the same place and has to upload the map again
for each one. The GM should pick an existing map instead, found by the place
the fight happens in. A fight does not need a place.

## Scope

- Goals: pick any combat map for the running fight, the place's maps first;
  an optional place on a fight; upload a new map from the picker, tagged with
  that place; reset the token positions.
- Non-goals (decided in the conversation): an order of a place's images set
  by the GM, a separate "Karten" section on the place page (maps show in the
  image strip like every other image).
- Out of scope (issue): GM and player versions of one map.

## Approaches

- **A. The place lives in the picker** (picked): the picker's place field
  stores the fight's place. The place only serves finding maps, so it sits
  where maps are found, and starting a fight asks for nothing more.
- B. The place as a property of the fight, set when creating it or in the
  combat header, read by the picker. Worth it only if the place should mean
  more than maps (fight lists, links from the place page); not wanted now.

## Design

**Database** (migration 036): `combat_sessions.place_id UUID NULL REFERENCES
places(id) ON DELETE SET NULL`. Written by whoever may update a combat session
today (GMs); no new policy. A DB test covers that a player cannot set it and
that deleting the place clears it. Regenerate `src/types/supabase.ts`.

**Picker** (`CombatMapPickerComponent`, popover from a "Karte wählen" button
in the combat map's GM toolbar; replaces the "Bild hochladen" button there,
"Bild entfernen" stays):

- A place field (the shared `<app-tag-picker>` limited to places, or a place
  select; builder's call) starting on the fight's place. Choosing or clearing
  it writes `combat_sessions.place_id` at once.
- With a place: `search_images` with kind `combat_map` and that place's tag
  including sub-places first, then all combat maps without those. Without a
  place: all combat maps. Newest first, paged like the gallery.
- A thumbnail grid (`.btn-image`); the current map is marked `.active`.
  Clicking one sets `combat_maps.image_id` and closes the picker. An image
  without an `image_map_settings` row gets the default one on pick.
- "Neue Karte hochladen" uploads as today (`keepSize`, default grid) and, with
  a place set, tags the image `map` with that place.

**Changing the map** keeps the tokens' positions in map pixels (unchanged
behaviour). A new GM button "Aufstellung zurücksetzen" deletes the running
fight's `combat_tokens`, so every combatant goes back to the staging row; it
asks for confirmation inline, not with a browser dialog.

**Which maps are a place's maps**: images of kind `combat_map` tagged with the
place or a sub-place, whatever the role. Older maps tagged nowhere appear
under "all combat maps".

## Left to the builder

The picker's layout, the place field's widget, page size, and how the
"place's maps" and "all maps" groups are separated visually. CLAUDE.md
(Combat Map, migration list) is updated with the change.
