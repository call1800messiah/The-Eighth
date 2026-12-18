import { TestBed } from '@angular/core/testing';
import { BehaviorSubject } from 'rxjs';

import { ApiService } from '../api.service';
import { AuthService } from '../auth.service';
import { SPOTIFY_CLIENT_ID } from './spotify-config';
import { SpotifyAuthService, SpotifyError } from './spotify-auth.service';

function json(body: any, status = 200): Response {
  return new Response(JSON.stringify(body), { status });
}

describe('SpotifyAuthService', () => {
  let user$: BehaviorSubject<any>;
  let row: { refresh_token: string } | null;
  let table: any;
  let fetchSpy: jasmine.Spy;
  let tokenCalls: () => string[][];
  let clientId: string | null;

  function create(): SpotifyAuthService {
    TestBed.configureTestingModule({
      providers: [
        { provide: ApiService, useValue: { from: () => table } },
        { provide: AuthService, useValue: { user$ } },
        { provide: SPOTIFY_CLIENT_ID, useValue: clientId },
      ],
    });
    const service = TestBed.inject(SpotifyAuthService);
    spyOn<any>(service, 'navigate');

    return service;
  }

  beforeEach(() => {
    clientId = 'client-1';
    user$ = new BehaviorSubject({ id: 'user-1', isGM: true });
    row = { refresh_token: 'stored' };
    sessionStorage.clear();

    table = {
      select: () => table,
      eq: () => table,
      maybeSingle: () => Promise.resolve({ data: row, error: null }),
      upsert: jasmine.createSpy('upsert').and.callFake((value: any) => {
        row = { refresh_token: value.refresh_token };
        return Promise.resolve({ error: null });
      }),
      update: jasmine.createSpy('update').and.callFake((value: any) => {
        row = { refresh_token: value.refresh_token };
        return table;
      }),
      delete: jasmine.createSpy('delete').and.callFake(() => {
        row = null;
        return table;
      }),
      then: (resolve: any) => Promise.resolve({ data: null, error: null }).then(resolve),
    };

    fetchSpy = spyOn(window, 'fetch');
    tokenCalls = () => fetchSpy.calls.allArgs()
      .filter(args => String(args[0]).includes('accounts.spotify.com'))
      .map(args => [...(args[1].body as URLSearchParams).entries()].map(([k, v]) => `${k}=${v}`));
  });

  function route(handlers: { token?: () => Response; api?: () => Response }) {
    fetchSpy.and.callFake((url: string) => Promise.resolve(
      url.includes('accounts.spotify.com')
        ? (handlers.token ?? (() => json({ access_token: 'access', expires_in: 3600 })))()
        : (handlers.api ?? (() => json({})))()
    ));
  }

  async function connected(service: SpotifyAuthService): Promise<boolean> {
    return new Promise(resolve => service.connected$.subscribe(v => v !== undefined && setTimeout(() => resolve(v))));
  }

  describe('connected$', () => {
    it('is false without a client id', async () => {
      clientId = null;
      const service = create();
      expect(service.enabled).toBeFalse();
      expect(await connected(service)).toBeFalse();
    });

    it('is false for a player even with a row', async () => {
      user$.next({ id: 'user-1', isGM: false });
      expect(await connected(create())).toBeFalse();
    });

    it('is false without a row', async () => {
      row = null;
      expect(await connected(create())).toBeFalse();
    });

    it('is true for a GM with a row', async () => {
      expect(await connected(create())).toBeTrue();
    });

    it('does not re-emit when user$ emits the same state again', async () => {
      const service = create();
      const values: boolean[] = [];
      service.connected$.subscribe(v => values.push(v));
      await new Promise(resolve => setTimeout(resolve, 20));
      user$.next({ id: 'user-1', isGM: true });
      await new Promise(resolve => setTimeout(resolve, 20));
      expect(values).toEqual([true]);
    });

    it('reads the connection once while the same GM is signed in', async () => {
      const reads = spyOn(table, 'maybeSingle').and.callThrough();
      const service = create();
      service.connected$.subscribe();
      await new Promise(resolve => setTimeout(resolve, 20));
      user$.next({ id: 'user-1', isGM: true, name: 'renamed' });
      user$.next({ id: 'user-1', isGM: true });
      await new Promise(resolve => setTimeout(resolve, 20));
      expect(reads).toHaveBeenCalledTimes(1);
    });

    it('reads it again when the GM role arrives late or the user changes', async () => {
      user$.next({ id: 'user-1', isGM: false });
      const reads = spyOn(table, 'maybeSingle').and.callThrough();
      const service = create();
      service.connected$.subscribe();
      await new Promise(resolve => setTimeout(resolve, 20));
      expect(reads).not.toHaveBeenCalled();
      user$.next({ id: 'user-1', isGM: true });
      await new Promise(resolve => setTimeout(resolve, 20));
      user$.next({ id: 'user-2', isGM: true });
      await new Promise(resolve => setTimeout(resolve, 20));
      expect(reads).toHaveBeenCalledTimes(2);
    });
  });

  describe('connect', () => {
    it('stores verifier and state and redirects to Spotify', async () => {
      const service = create();
      await service.connect();

      const stored = JSON.parse(sessionStorage.getItem('spotify.pkce'));
      expect(stored.verifier.length).toBe(64);
      const url = new URL((service as any).navigate.calls.mostRecent().args[0]);
      expect(url.origin + url.pathname).toBe('https://accounts.spotify.com/authorize');
      expect(url.searchParams.get('state')).toBe(stored.state);
      expect(url.searchParams.get('code_challenge_method')).toBe('S256');
      expect(url.searchParams.get('scope')).toBe('user-read-playback-state user-modify-playback-state');
      expect(url.searchParams.get('client_id')).toBe('client-1');
    });
  });

  describe('completeConnect', () => {
    it('exchanges the code and stores the refresh token', async () => {
      route({ token: () => json({ access_token: 'a', expires_in: 3600, refresh_token: 'fresh' }) });
      sessionStorage.setItem('spotify.pkce', JSON.stringify({ verifier: 'v', state: 's' }));
      const service = create();

      await service.completeConnect({ code: 'c', state: 's' });

      const body = tokenCalls()[0];
      expect(body).toContain('grant_type=authorization_code');
      expect(body).toContain('code=c');
      expect(body).toContain('client_id=client-1');
      expect(body).toContain('code_verifier=v');
      expect(body.some(p => p.startsWith('redirect_uri='))).toBeTrue();
      expect(table.upsert).toHaveBeenCalledWith(jasmine.objectContaining({ user_id: 'user-1', refresh_token: 'fresh' }));
      expect(sessionStorage.getItem('spotify.pkce')).toBeNull();
    });

    it('throws failed on a state mismatch without a request', async () => {
      sessionStorage.setItem('spotify.pkce', JSON.stringify({ verifier: 'v', state: 's' }));
      const service = create();

      await expectAsync(service.completeConnect({ code: 'c', state: 'other' }))
        .toBeRejectedWith(jasmine.objectContaining({ code: 'failed' }));
      expect(fetchSpy).not.toHaveBeenCalled();
    });

    it('throws failed when Spotify reports an error', async () => {
      sessionStorage.setItem('spotify.pkce', JSON.stringify({ verifier: 'v', state: 's' }));
      await expectAsync(create().completeConnect({ error: 'access_denied', state: 's' }))
        .toBeRejectedWith(jasmine.objectContaining({ code: 'failed' }));
    });
  });

  describe('fetchApi', () => {
    it('refreshes first when no token is cached, then sends the bearer token', async () => {
      route({});
      const service = create();

      await service.fetchApi('/me/player');

      expect(tokenCalls()[0]).toContain('grant_type=refresh_token');
      expect(tokenCalls()[0]).toContain('refresh_token=stored');
      const [url, init] = fetchSpy.calls.mostRecent().args;
      expect(url).toBe('https://api.spotify.com/v1/me/player');
      expect(new Headers(init.headers).get('Authorization')).toBe('Bearer access');
    });

    it('reuses a valid token', async () => {
      route({});
      const service = create();
      await service.fetchApi('/a');
      await service.fetchApi('/b');
      expect(tokenCalls().length).toBe(1);
    });

    it('refreshes an expired token', async () => {
      route({});
      const service = create();
      await service.fetchApi('/a');
      (service as any).expiresAt = Date.now() + 30_000;
      await service.fetchApi('/b');
      expect(tokenCalls().length).toBe(2);
    });

    it('refreshes on a 401 and retries once', async () => {
      let calls = 0;
      route({ api: () => json({}, ++calls === 1 ? 401 : 200) });
      const response = await create().fetchApi('/a');
      expect(response.status).toBe(200);
      expect(tokenCalls().length).toBe(2);
    });

    it('throws reconnect on a second 401', async () => {
      route({ api: () => json({}, 401) });
      await expectAsync(create().fetchApi('/a'))
        .toBeRejectedWith(jasmine.objectContaining({ code: 'reconnect' }));
    });

    it('stores a rotated refresh token', async () => {
      route({ token: () => json({ access_token: 'a', expires_in: 3600, refresh_token: 'rotated' }) });
      await create().fetchApi('/a');
      expect(table.update).toHaveBeenCalledWith(jasmine.objectContaining({ refresh_token: 'rotated' }));
      expect(row.refresh_token).toBe('rotated');
    });

    it('leaves the row alone when no new refresh token arrives', async () => {
      route({});
      await create().fetchApi('/a');
      expect(table.update).not.toHaveBeenCalled();
    });

    it('retries with a token another tab stored after invalid_grant', async () => {
      let calls = 0;
      route({
        token: () => {
          if (++calls === 1) {
            row = { refresh_token: 'newer' };
            return json({ error: 'invalid_grant' }, 400);
          }
          return json({ access_token: 'a', expires_in: 3600 });
        },
      });

      const response = await create().fetchApi('/a');

      expect(response.status).toBe(200);
      expect(tokenCalls()[1]).toContain('refresh_token=newer');
    });

    it('throws reconnect on invalid_grant with an unchanged token', async () => {
      route({ token: () => json({ error: 'invalid_grant' }, 400) });
      await expectAsync(create().fetchApi('/a'))
        .toBeRejectedWith(jasmine.objectContaining({ code: 'reconnect' }));
      expect(tokenCalls().length).toBe(1);
    });

    it('throws failed on another token error', async () => {
      route({ token: () => json({}, 500) });
      await expectAsync(create().fetchApi('/a'))
        .toBeRejectedWith(jasmine.objectContaining({ code: 'failed' }));
    });

    it('shares one refresh between parallel calls', async () => {
      route({});
      const service = create();
      await Promise.all([service.fetchApi('/a'), service.fetchApi('/b')]);
      expect(tokenCalls().length).toBe(1);
    });
  });

  describe('user change', () => {
    it('does not reuse the previous users token', async () => {
      route({});
      const service = create();
      await service.fetchApi('/a');

      row = { refresh_token: 'other-user-token' };
      user$.next({ id: 'user-2', isGM: true });
      await service.fetchApi('/b');

      expect(tokenCalls().length).toBe(2);
      expect(tokenCalls()[1]).toContain('refresh_token=other-user-token');
    });

    it('keeps the cache when only the roles load', async () => {
      route({});
      const service = create();
      await service.fetchApi('/a');
      user$.next({ id: 'user-1', isGM: true });
      await service.fetchApi('/b');
      expect(tokenCalls().length).toBe(1);
    });

    it('does not cache a refresh that finishes after the user changed', async () => {
      let release: (r: Response) => void;
      fetchSpy.and.callFake((url: string) => url.includes('accounts.spotify.com')
        ? new Promise<Response>(resolve => release = resolve)
        : Promise.resolve(json({})));
      const service = create();

      const first = service.fetchApi('/a');
      await new Promise(resolve => setTimeout(resolve));
      user$.next({ id: 'user-2', isGM: true });
      release(json({ access_token: 'old', expires_in: 3600 }));

      await expectAsync(first).toBeRejectedWith(jasmine.objectContaining({ code: 'failed' }));
      expect((service as any).accessToken).toBeNull();
    });
  });

  describe('disconnect', () => {
    it('deletes the row and drops the token', async () => {
      route({});
      const service = create();
      await service.fetchApi('/a');

      await service.disconnect();

      expect(table.delete).toHaveBeenCalled();
      await expectAsync(service.fetchApi('/b'))
        .toBeRejectedWith(jasmine.objectContaining({ code: 'reconnect' }));
    });
  });

  it('SpotifyError carries its code', () => {
    const error = new SpotifyError('no-device');
    expect(error.code).toBe('no-device');
    expect(error instanceof Error).toBeTrue();
  });
});
