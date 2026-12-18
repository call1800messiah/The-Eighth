import { unescapeMentionLabel } from './mentions';
import {
  SPOTIFY_LINK_START,
  formatSpotifyLink,
  parseSpotifyUrl,
  placeholderTitle,
  spotifyLabel,
  spotifyUri,
  spotifyUrl,
  splitSpotifyLabel,
} from './spotify-links';

const TRACK = '4cOdK2wGLETKBW3PvgPWqT';
const ALBUM = '1DFixLWuPkv3KT3TnV35m3';
const PLAYLIST = '37i9dQZF1DXcBWIGoYBM5M';

describe('spotify links', () => {
  describe('parseSpotifyUrl', () => {
    it('reads a share link and ignores its query', () => {
      expect(parseSpotifyUrl(`https://open.spotify.com/track/${TRACK}?si=abc`)).toEqual({ kind: 'track', id: TRACK });
    });

    it('reads a localized link', () => {
      expect(parseSpotifyUrl(`https://open.spotify.com/intl-de/album/${ALBUM}`)).toEqual({ kind: 'album', id: ALBUM });
    });

    it('reads a spotify: URI', () => {
      expect(parseSpotifyUrl(`spotify:playlist:${PLAYLIST}`)).toEqual({ kind: 'playlist', id: PLAYLIST });
    });

    it('ignores surrounding whitespace', () => {
      expect(parseSpotifyUrl(`  https://open.spotify.com/track/${TRACK}\n`)).toEqual({ kind: 'track', id: TRACK });
    });

    it('refuses anything else', () => {
      expect(parseSpotifyUrl(`https://open.spotify.com/artist/${TRACK}`)).toBeNull();
      expect(parseSpotifyUrl(`https://evil.example/track/${TRACK}`)).toBeNull();
      expect(parseSpotifyUrl(`https://open.spotify.com.evil.example/track/${TRACK}`)).toBeNull();
      expect(parseSpotifyUrl(`https://open.spotify.com/track/${TRACK.slice(1)}`)).toBeNull();
      expect(parseSpotifyUrl(`see https://open.spotify.com/track/${TRACK}`)).toBeNull();
      expect(parseSpotifyUrl('javascript:alert(1)')).toBeNull();
      expect(parseSpotifyUrl('')).toBeNull();
    });
  });

  it('builds the canonical URL and URI', () => {
    expect(spotifyUrl({ kind: 'album', id: ALBUM })).toBe(`https://open.spotify.com/album/${ALBUM}`);
    expect(spotifyUri({ kind: 'track', id: TRACK })).toBe(`spotify:track:${TRACK}`);
  });

  describe('SPOTIFY_LINK_START', () => {
    it('matches a link at the start of the input', () => {
      const match = SPOTIFY_LINK_START.exec(`[Song](https://open.spotify.com/intl-de/track/${TRACK}?si=x) rest`);
      expect(match[0]).toBe(`[Song](https://open.spotify.com/intl-de/track/${TRACK}?si=x)`);
      expect([match[1], match[2], match[3]]).toEqual(['Song', 'track', TRACK]);
    });

    it('does not match an ordinary link or a link further in', () => {
      expect(SPOTIFY_LINK_START.exec('[x](https://example.org)')).toBeNull();
      expect(SPOTIFY_LINK_START.exec(`a [x](https://open.spotify.com/track/${TRACK})`)).toBeNull();
    });
  });

  describe('labels', () => {
    it('joins title and artist with an en dash', () => {
      expect(spotifyLabel({ title: 'Song', subtitle: 'Band' })).toBe('Song – Band');
      expect(spotifyLabel({ title: 'Song', subtitle: '' })).toBe('Song');
    });

    it('splits at the last separator', () => {
      expect(splitSpotifyLabel('Song – Live – Band')).toEqual({ title: 'Song – Live', subtitle: 'Band' });
      expect(splitSpotifyLabel('hier')).toEqual({ title: 'hier', subtitle: '' });
    });

    it('formats a canonical link', () => {
      expect(formatSpotifyLink({ kind: 'track', id: TRACK, title: 'Song – Live', subtitle: 'Band' }))
        .toBe(`[Song – Live – Band](https://open.spotify.com/track/${TRACK})`);
    });

    it('round-trips a title with brackets', () => {
      const markdown = formatSpotifyLink({ kind: 'album', id: ALBUM, title: 'Best of [Remastered]', subtitle: 'Band' });
      const match = SPOTIFY_LINK_START.exec(markdown);
      expect(match[0]).toBe(markdown);
      expect(splitSpotifyLabel(unescapeMentionLabel(match[1]))).toEqual({ title: 'Best of [Remastered]', subtitle: 'Band' });
    });
  });

  it('names placeholders by kind', () => {
    expect(placeholderTitle('track')).toBe('Spotify-Track');
    expect(placeholderTitle('album')).toBe('Spotify-Album');
    expect(placeholderTitle('playlist')).toBe('Spotify-Playlist');
  });
});
