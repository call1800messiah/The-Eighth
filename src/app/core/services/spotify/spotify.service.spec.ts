import { TestBed } from '@angular/core/testing';
import { BehaviorSubject } from 'rxjs';

import { SpotifyAuthService, SpotifyError } from './spotify-auth.service';
import { SpotifyService, spotifyErrorMessage } from './spotify.service';

const TRACK = { kind: 'track', id: '4cOdK2wGLETKBW3PvgPWqT' } as const;
const ALBUM = { kind: 'album', id: '1DFixLWuPkv3KT3TnV35m3' } as const;
const PLAYLIST = { kind: 'playlist', id: '37i9dQZF1DXcBWIGoYBM5M' } as const;

function json(body: any, status = 200): Response {
  return new Response(JSON.stringify(body), { status });
}

describe('SpotifyService', () => {
  let connected$: BehaviorSubject<boolean>;
  let fetchApi: jasmine.Spy;
  let fetchSpy: jasmine.Spy;
  let service: SpotifyService;
  let devices: any[];
  let playResponse: () => Response;

  beforeEach(() => {
    connected$ = new BehaviorSubject(true);
    devices = [{ id: 'dev-1', is_active: true, type: 'Smartphone', name: 'Phone' }];
    playResponse = () => new Response(null, { status: 204 });
    fetchApi = jasmine.createSpy('fetchApi').and.callFake(async (path: string) =>
      path === '/me/player/devices' ? json({ devices }) : playResponse());
    fetchSpy = spyOn(window, 'fetch').and.callFake(async () => json({ title: 'Oembed Title' }));

    TestBed.configureTestingModule({
      providers: [{ provide: SpotifyAuthService, useValue: { connected$, fetchApi } }],
    });
    service = TestBed.inject(SpotifyService);
  });

  function playCall() {
    return fetchApi.calls.allArgs().find(a => a[0] !== '/me/player/devices');
  }

  it('re-exports connected$', () => {
    expect(service.connected$).toBe(connected$ as any);
  });

  it('maps error codes to messages', () => {
    expect(spotifyErrorMessage('no-device')).toBe('Öffne Spotify auf diesem Gerät');
    expect(spotifyErrorMessage('premium-required')).toBe('Spotify Premium erforderlich');
    expect(spotifyErrorMessage('reconnect')).toBe('Spotify neu verbinden');
    expect(spotifyErrorMessage('failed')).toBe('Spotify hat nicht geantwortet');
  });

  describe('device choice', () => {
    it('prefers the active device', async () => {
      devices = [
        { id: 'pc', is_active: false, type: 'Computer' },
        { id: 'phone', is_active: true, type: 'Smartphone' },
      ];
      await service.play(TRACK);

      expect(playCall()[0]).toContain('device_id=phone');
    });

    it('falls back to the first computer', async () => {
      devices = [
        { id: 'phone', is_active: false, type: 'Smartphone' },
        { id: 'pc1', is_active: false, type: 'Computer' },
        { id: 'pc2', is_active: false, type: 'Computer' },
      ];
      await service.play(TRACK);

      expect(playCall()[0]).toContain('device_id=pc1');
    });

    it('throws no-device and sends no play request without a fit', async () => {
      devices = [{ id: 'phone', is_active: false, type: 'Smartphone' }];

      await expectAsync(service.play(TRACK)).toBeRejectedWith(jasmine.objectContaining({ code: 'no-device' }));
      expect(playCall()).toBeUndefined();
    });
  });

  describe('play', () => {
    it('plays a track by uris', async () => {
      await service.play(TRACK);
      const [path, init] = playCall();

      expect(path).toBe('/me/player/play?device_id=dev-1');
      expect(init.method).toBe('PUT');
      expect(JSON.parse(init.body)).toEqual({ uris: ['spotify:track:' + TRACK.id] });
    });

    it('plays an album and a playlist by context', async () => {
      await service.play(ALBUM);
      expect(JSON.parse(playCall()[1].body)).toEqual({ context_uri: 'spotify:album:' + ALBUM.id });

      fetchApi.calls.reset();
      await service.play(PLAYLIST);
      expect(JSON.parse(playCall()[1].body)).toEqual({ context_uri: 'spotify:playlist:' + PLAYLIST.id });
    });
  });

  describe('repeat', () => {
    const repeatCalls = () => fetchApi.calls.allArgs().filter(a => a[0].startsWith('/me/player/repeat'));
    const paths = () => fetchApi.calls.allArgs().map(a => a[0]).filter(p => p !== '/me/player/devices');

    it('repeats a track on its own, after starting it', async () => {
      await service.play(TRACK);

      expect(paths()).toEqual(['/me/player/play?device_id=dev-1', '/me/player/repeat?state=track&device_id=dev-1']);
      expect(repeatCalls()[0][1].method).toBe('PUT');
    });

    it('repeats an album or a playlist as a whole', async () => {
      await service.play(ALBUM);
      expect(repeatCalls().map(a => a[0])).toEqual(['/me/player/repeat?state=context&device_id=dev-1']);

      fetchApi.calls.reset();
      await service.play(PLAYLIST);
      expect(repeatCalls().map(a => a[0])).toEqual(['/me/player/repeat?state=context&device_id=dev-1']);
    });

    it('still counts as played when setting repeat fails', async () => {
      fetchApi.and.callFake(async (path: string) => {
        if (path === '/me/player/devices') {
          return json({ devices });
        }
        return path.startsWith('/me/player/repeat') ? new Response(null, { status: 500 }) : new Response(null, { status: 204 });
      });

      await expectAsync(service.play(TRACK)).toBeResolved();
    });

    it('still counts as played when the repeat request throws', async () => {
      fetchApi.and.callFake(async (path: string) => {
        if (path === '/me/player/devices') {
          return json({ devices });
        }
        if (path.startsWith('/me/player/repeat')) {
          throw new TypeError('network');
        }
        return new Response(null, { status: 204 });
      });

      await expectAsync(service.play(TRACK)).toBeResolved();
    });

    it('sets no repeat when playing failed', async () => {
      playResponse = () => new Response(null, { status: 403 });

      await expectAsync(service.play(TRACK)).toBeRejected();
      expect(repeatCalls()).toEqual([]);
    });

    it('leaves repeat alone when queueing', async () => {
      await service.queue(TRACK);

      expect(repeatCalls()).toEqual([]);
    });
  });

  describe('queue', () => {
    it('posts the track to the queue, accepting a 200 with a body', async () => {
      playResponse = () => json({ queued: true }, 200);
      await service.queue(TRACK);
      const [path, init] = playCall();

      expect(path).toBe(`/me/player/queue?uri=spotify%3Atrack%3A${TRACK.id}&device_id=dev-1`);
      expect(init.method).toBe('POST');
    });
  });

  describe('errors', () => {
    it('maps 403 to premium-required', async () => {
      playResponse = () => json({ error: { status: 403, reason: 'PREMIUM_REQUIRED' } }, 403);
      await expectAsync(service.play(TRACK)).toBeRejectedWith(jasmine.objectContaining({ code: 'premium-required' }));
    });

    it('maps any other 403 to failed, not to premium-required', async () => {
      playResponse = () => json({ error: { status: 403, message: 'Player command failed: Restriction violated', reason: 'UNKNOWN' } }, 403);
      await expectAsync(service.queue(TRACK)).toBeRejectedWith(jasmine.objectContaining({ code: 'failed' }));
    });

    it('maps a 403 without a readable body to failed', async () => {
      playResponse = () => new Response('nope', { status: 403 });
      await expectAsync(service.play(TRACK)).toBeRejectedWith(jasmine.objectContaining({ code: 'failed' }));
    });

    it('maps 404 NO_ACTIVE_DEVICE to no-device', async () => {
      playResponse = () => json({ error: { status: 404, reason: 'NO_ACTIVE_DEVICE' } }, 404);
      await expectAsync(service.queue(TRACK)).toBeRejectedWith(jasmine.objectContaining({ code: 'no-device' }));
    });

    it('maps 500 to failed', async () => {
      playResponse = () => json({}, 500);
      await expectAsync(service.play(TRACK)).toBeRejectedWith(jasmine.objectContaining({ code: 'failed' }));
    });

    it('passes a reconnect error through', async () => {
      fetchApi.and.rejectWith(new SpotifyError('reconnect'));
      await expectAsync(service.play(TRACK)).toBeRejectedWith(jasmine.objectContaining({ code: 'reconnect' }));
    });

    it('maps a failing device list to failed', async () => {
      fetchApi.and.resolveTo(json({}, 500));
      await expectAsync(service.play(TRACK)).toBeRejectedWith(jasmine.objectContaining({ code: 'failed' }));
    });
  });

  describe('lookup', () => {
    it('reads a track through the API while connected', async () => {
      fetchApi.and.resolveTo(json({ name: 'Song', artists: [{ name: 'A' }, { name: 'B' }] }));

      expect(await service.lookup(TRACK)).toEqual({ title: 'Song', subtitle: 'A, B' });
      expect(fetchApi.calls.mostRecent().args[0]).toBe('/tracks/' + TRACK.id);
      expect(fetchSpy).not.toHaveBeenCalled();
    });

    it('reads an album the same way', async () => {
      fetchApi.and.resolveTo(json({ name: 'Rec', artists: [{ name: 'A' }] }));

      expect(await service.lookup(ALBUM)).toEqual({ title: 'Rec', subtitle: 'A' });
      expect(fetchApi.calls.mostRecent().args[0]).toBe('/albums/' + ALBUM.id);
    });

    it('reads a playlist with its owner', async () => {
      fetchApi.and.resolveTo(json({ name: 'Mix', owner: { display_name: 'Me' } }));

      expect(await service.lookup(PLAYLIST)).toEqual({ title: 'Mix', subtitle: 'Me' });
      expect(fetchApi.calls.mostRecent().args[0]).toBe(`/playlists/${PLAYLIST.id}?fields=name,owner(display_name)`);
    });

    it('uses oEmbed only while not connected', async () => {
      connected$.next(false);

      expect(await service.lookup(TRACK)).toEqual({ title: 'Oembed Title', subtitle: '' });
      expect(fetchApi).not.toHaveBeenCalled();
      expect(fetchSpy.calls.mostRecent().args[0]).toBe(
        'https://open.spotify.com/oembed?url=' + encodeURIComponent('https://open.spotify.com/track/' + TRACK.id));
    });

    it('falls back to oEmbed when the API fails', async () => {
      fetchApi.and.resolveTo(json({}, 500));
      expect(await service.lookup(TRACK)).toEqual({ title: 'Oembed Title', subtitle: '' });

      fetchApi.and.rejectWith(new SpotifyError('reconnect'));
      expect(await service.lookup(TRACK)).toEqual({ title: 'Oembed Title', subtitle: '' });
    });

    it('returns null when both fail', async () => {
      fetchApi.and.resolveTo(json({}, 500));
      fetchSpy.and.callFake(async () => json({}, 404));
      expect(await service.lookup(TRACK)).toBeNull();

      fetchSpy.and.rejectWith(new TypeError('network'));
      expect(await service.lookup(TRACK)).toBeNull();
    });
  });
});
