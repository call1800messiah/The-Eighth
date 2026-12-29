# Redesign 6: Combat view, combat map, enemy library and turn tracking — design

Issues #113 and #114, milestone "UI redesign", branch `redesign-113-combat`, one PR into `redesign`. Builds on the shell (#109), the shared components (#110), the person page (#111) and the session flow (#112).

Boards: "Kampf · Spielleitung, Karten", "Kampf · Spieler", "Kampf · Karte" (GM and player), "Kampf · Karte wählen", "Gegner · Liste (SL)", "Gegner · Eintrag (SL)", and the tablet and phone versions of the combat view.

## Intent

The GM runs a fight from one screen: whose turn it is, how everyone is doing, and what an enemy can do, without paper beside the laptop. Players see the same fight, reduced to what their characters would know.

## Goals

- Round, combatant on turn and who has acted, live for everyone (#114).
- One card per combatant with everything that changes during a fight on it.
- A combatant's details in the right panel; the cards stay where they are.
- One attack component for the combat panel, the Held panel and the Kampf tab.
- The enemy library as image cards, an entry as a page edited section by section.

## Non-goals

- The sum of all modifiers and multiplying wound values (#115). Cards list each state with its stored modifiers.
- Database rules for a player's initiative roll (#116).
- Access per enemy type and the players' Gegner list (#117): no visibility button until it does something.
- "Kampf beenden", planning several fights, condition durations.

## Decisions

| Question | Decision | By |
| --- | --- | --- |
| Turn tracking | #114 is part of this step, so the turn bar, cards and initiative order are built once | user |
| Delivery | One PR | user |
| Visibility button on enemies | Left out until #117 | user |
| Undoing a step | The session keeps a short history of its turns, so Zurück restores exactly what was there, also after a combatant joined or left | design |
| A new fight | "Neu beginnen" in the turn bar goes back to KR 1. There is no "Kampf beenden", so nothing else would reset the round. Zurück undoes it | design |
| GM damage | Tapping a target takes TP − RS off at once, as on the board. Players' damage still waits for the GM | board |
| Adding and removing combatants | GM only in the app, as on the boards. Players could do this in the old view; RLS is unchanged | board |
| Initiative (with "Kampfunfähig") and states | The GM on every card, players on their own characters. Decided in the app only; RLS still lets any signed-in user write them (#116 covers initiative) | user |
| Modifier in combat | The shared roll modifier (+N is easier), like everywhere else. The old "Erschwernis" field, where +N was harder, is gone | house rule |

## Design

### Turn tracking (migration 041, additive)

- `combat_sessions.round`, `active_combatant_id` (FK, `ON DELETE SET NULL`) and `turn_history`; `combatants.has_acted`.
- `next_turn(session)`, `previous_turn(session)` and `restart_turns(session)`: GM only, one transaction each, with the session row locked.
- Order: initiative descending, then id, only combatants that are `active`. The app sorts the same way.
- Weiter marks the current combatant as acted and goes to the first who has not acted. When nobody is left, the next round starts and every mark is cleared.
- A combatant who joins while a turn is running does not act in this round: a trigger marks them as acted.
- `combat_sessions` is writable by GMs only already. `combatants` is writable by everyone signed in, so a trigger refuses a change of `has_acted` by anyone but a GM.

### Combat view

- Header: "Kampf", the view switch Karten / Karte, and for the GM "Hinzufügen"; on phones all three are icons beside the title.
- Turn bar: KR, initiative, name. GM: Zurück, Weiter, "Neu beginnen"; N and Shift+N, ignored in text fields. Players: how many turns until their next character.
- Damage requests below it (GM).
- Card: portrait or initials, initiative badge (the GM and the owner edit it in place, with "Kampfunfähig"), energies as bars, states as rows. GM and owner: "+ Zustand", × per state. GM: a menu (rename, edit values, remove), and AT / PA / TP for enemies and NPCs. Own characters are framed teal, the one on turn gold.
- Players see enemies and NPCs as a rough state, as before.
- Clicking a name opens the combatant in the right panel. The GM sees attacks, values and the stat block; players see the card's content.

### Right panel

`PanelService.openView(title, component, props)` shows a component that is not a form: it closes like a tool, and a form opened from it returns to it. The combatant and "Zum Kampf hinzufügen" use it.

### Attacks

`AttackRollService` holds the last check and the last damage per attacker, so a roll on a card shows up in the panel. `app-attacks` renders it: AT / PA / TP, confirmation, hit zone, targets, and for players "Wartet auf SL".

### Map

- GM: initiative list beside the map. Players: the map fills the height the pane has left, so the page does not scroll, and the portrait strip floats over its top, inset from both sides. "Ganze Karte zeigen" fits the map below the strip.
- Zoom, grid and "Karte wählen" sit on the map; grid settings fold out. "Bild entfernen" and "Aufstellung zurücksetzen" moved into the picker.
- The combatant on turn has a gold ring, own characters a teal one.

### Gegner

- List: cards by category with their variants, filter, "Neuer Gegner".
- Entry: image, "In den Kampf", "Als NSC anlegen", menu. The stat block is split into sections by the schema's field types; each has a pencil that turns it into fields where it stands.
- Values a variant changes carry a gold dot and the base's value as tooltip.

## Single-campaign assumption

The running fight is the one session with `is_active`, across the whole database, as before. Multi-campaign support must scope it.

## Acceptance

- A fight with PCs, a library enemy with variants and a free combatant runs on laptop (GM) and tablet or phone (player).
- Weiter, Zurück and the shortcuts work, and the round counts up.
- Database test: players cannot change round, active combatant or `has_acted`.
- No `.btn`, `.form-group` or old variables left in `src/app/combat` and `src/app/enemies`.
