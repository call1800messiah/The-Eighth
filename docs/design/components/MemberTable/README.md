# MemberTable

The GM's list of everyone in the campaign, at the bottom of Einstellungen.

- **Columns:** member (initials), role (per campaign), their characters as small round avatars (name on hover), the five visibility switches, and the row actions **Passwort setzen** (key) and edit.
- **Visibility switches** decide what a member sees about people they don't own: full name, title, banner, whereabouts, ancestry. Own characters are always shown in full. The flags live on `campaign_members`, so they differ per campaign.
- The GM's row says "sieht alles"; Claude's says "liest alles, schreibt nur Entwürfe". Neither has switches.
- **No mail:** the app sends no e-mail, so there are no invites and no reset links. The GM creates a member (name, e-mail, password, role) in the form below the table and sets new passwords with the key.
