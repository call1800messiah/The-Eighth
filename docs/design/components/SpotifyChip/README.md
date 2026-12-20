# SpotifyChip

A Spotify link in any rich text becomes a chip. Its own soft green, so it never reads as a mention (teal, blue, violet) or a gold action.

- **GM with Spotify connected:** play button, title, artist muted, "Album" or "Playlist" as a small tag. A click starts it in the Spotify app on the GM's computer (a track repeats; album and playlist loop as a whole). Tracks get a second segment, ≡+ = Als Nächstes.
- **States:** rest, hover (the play button fills), starting (`aria-busy`, a spinning ring). Then it is back at rest: no tick, no message; the music playing is the confirmation.
- **Players, and a GM without connection:** `te-splabel`, a quiet label with a note icon. No button look, no request to Spotify.
- **Editor:** `te-spatom`; a click selects it (gold ring), Backspace deletes it. A pasted link shows "Spotify-Playlist …" until title and artist arrive.
- Errors go to Toasts ("Öffne Spotify auf diesem Gerät.", "Spotify Premium erforderlich.", "Die Spotify-Anmeldung ist abgelaufen." with Neu verbinden).
