# Redesign: Übersicht, pinned people and settings

Issues #122 and #123. Part of the UI redesign (branch `redesign`).

## Decisions: Übersicht

| Question | Decision |
|---|---|
| Whose characters? | A player's own living ones, large, with links to Werte and Kampf. A GM sees "Die Gruppe": every living PC of a player, smaller, with the player's name; not the GMs' own. |
| What is in the facts line? | Date, ship, captain, crew; Ausdauer-Malus and Vermögen stay from the old page while they are set. AP for GMs only. Values that are not set are left out. |
| How are they edited? | The GM's pencil swaps the line for the form. Only edited fields are saved, so two GMs do not overwrite each other. |
| Which quests? | Open ones, expanded, the same for GMs and players: no ticks, progress or access. |
| What is a quick note visible for? | The author and the GMs, or everyone. "Alle" saves first and shares second; if sharing fails, a toast says the note is still private. |
| Which notes are listed? | The player's own, newest first, as the cards of `/notes`, editable in place. GMs have no notes block. |
| Timeline | Loaded whole instead of in pages (it is short text, 132 events today). Edited in place by GMs and the timeline's owner, as RLS allows; new events in the panel. |

## Decisions: pins

- `person_pins` has its own `id` as primary key and `(user_id, person_id)` as a unique constraint, unlike the composite key in the issue: realtime sends a deleted row's primary key to every subscriber, which would tell who had pinned whom.
- A pin can be read only while its person can. It is kept when the person is hidden and shows again when they are shared again.

## Decisions: settings

- Everyone: display name, password, text size, sign-out. The e-mail is fixed. GMs also: Spotify, the campaign's name, the members.
- Changing the password asks for the current one, checked by signing in with it.
- Members and what they may see are shown, not edited. RLS lets users update only their own row, and creating members and setting their passwords needs a server-side function; both belong to the multi-campaign plan.

## Single-campaign assumption

One campaign, one timeline, and every user is a member of it. Multi-campaign support has to scope the characters, the member table and `person_pins` (`campaign_id`) by campaign.
