/**
 * Spotify play links are stored as ordinary Markdown links to Spotify's web
 * player, so a text stays readable (and the link works) outside the app:
 *
 *   [Title – Artist](https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT)
 *
 * The app draws them as play chips instead. The label carries no icon; the
 * chip adds it. Reading accepts what Spotify's share button produces (an
 * `intl-xx/` segment, a `?si=` query); writing uses the canonical form.
 */

import { escapeMentionLabel } from './mentions';

export type SpotifyKind = 'track' | 'album' | 'playlist';

export interface SpotifyRef {
  kind: SpotifyKind;
  id: string;
}

/** What a chip shows. `subtitle` is the artist (or a playlist's owner), '' when unknown. */
export interface SpotifyMeta {
  title: string;
  subtitle: string;
}

export interface SpotifyLink extends SpotifyRef, SpotifyMeta {}

const KIND = '(track|album|playlist)';
const ID = '([A-Za-z0-9]{22})';
const WEB_URL = `https://open\\.spotify\\.com/(?:intl-[a-z]{2}(?:-[a-z]{2})?/)?${KIND}/${ID}(?:\\?[^\\s)#]*)?(?:#[^\\s)]*)?`;
const LABEL = '((?:\\\\.|[^\\\\\\[\\]\\n])*)';

/** What the Markdown tokenizers look for to find where a Spotify link may start. */
export const SPOTIFY_LINK_MARKER = '](https://open.spotify.com/';

/** A whole Spotify link at the start of the input. Groups: 1 label (escaped), 2 kind, 3 id. */
export const SPOTIFY_LINK_START = new RegExp(`^\\[${LABEL}\\]\\(${WEB_URL}\\)`);

const WHOLE_URL = new RegExp(`^${WEB_URL}$`);
const WHOLE_URI = new RegExp(`^spotify:${KIND}:${ID}$`);

const SEPARATOR = ' – ';

const PLACEHOLDERS: Record<SpotifyKind, string> = {
  track: 'Spotify-Track',
  album: 'Spotify-Album',
  playlist: 'Spotify-Playlist',
};


/** A text that is nothing but a Spotify link or URI, or null. */
export function parseSpotifyUrl(text: string): SpotifyRef | null {
  const trimmed = (text ?? '').trim();
  const match = WHOLE_URL.exec(trimmed) ?? WHOLE_URI.exec(trimmed);
  return match ? { kind: match[1] as SpotifyKind, id: match[2] } : null;
}


export function spotifyUrl(ref: SpotifyRef): string {
  return `https://open.spotify.com/${ref.kind}/${ref.id}`;
}


export function spotifyUri(ref: SpotifyRef): string {
  return `spotify:${ref.kind}:${ref.id}`;
}


export function spotifyLabel(meta: SpotifyMeta): string {
  return meta.subtitle ? `${meta.title}${SEPARATOR}${meta.subtitle}` : meta.title;
}


/** Splits at the last separator, so a title may contain one itself. */
export function splitSpotifyLabel(label: string): SpotifyMeta {
  const index = label.lastIndexOf(SEPARATOR);
  return index < 0
    ? { title: label, subtitle: '' }
    : { title: label.slice(0, index), subtitle: label.slice(index + SEPARATOR.length) };
}


export function formatSpotifyLink(link: SpotifyLink): string {
  return `[${escapeMentionLabel(spotifyLabel(link))}](${spotifyUrl(link)})`;
}


export function placeholderTitle(kind: SpotifyKind): string {
  return PLACEHOLDERS[kind];
}
