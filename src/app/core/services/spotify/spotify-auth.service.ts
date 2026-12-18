import { Injectable, inject } from '@angular/core';
import { BehaviorSubject, Observable, combineLatest, firstValueFrom, from, of } from 'rxjs';
import { distinctUntilChanged, map, shareReplay, switchMap } from 'rxjs/operators';

import { ApiService } from '../api.service';
import { AuthService } from '../auth.service';
import { SPOTIFY_CLIENT_ID, SPOTIFY_SCOPES, spotifyRedirectUri } from './spotify-config';

const AUTHORIZE_URL = 'https://accounts.spotify.com/authorize';
const TOKEN_URL = 'https://accounts.spotify.com/api/token';
const API_URL = 'https://api.spotify.com/v1';
const PKCE_KEY = 'spotify.pkce';
const EXPIRY_MARGIN_MS = 60_000;


export type SpotifyErrorCode = 'no-device' | 'premium-required' | 'reconnect' | 'failed';

export class SpotifyError extends Error {
  constructor(public code: SpotifyErrorCode, message?: string) {
    super(message ?? code);
    this.name = 'SpotifyError';
  }
}


interface TokenResult {
  ok: boolean;
  invalidGrant?: boolean;
  accessToken?: string;
  expiresIn?: number;
  refreshToken?: string;
}


function base64Url(bytes: Uint8Array): string {
  let binary = '';
  bytes.forEach(b => binary += String.fromCharCode(b));

  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}


function randomString(length: number): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~';
  const bytes = crypto.getRandomValues(new Uint8Array(length));

  return Array.from(bytes, b => chars[b % chars.length]).join('');
}


@Injectable({
  providedIn: 'root'
})
export class SpotifyAuthService {
  private api = inject(ApiService);
  private auth = inject(AuthService);
  private clientId = inject(SPOTIFY_CLIENT_ID);

  readonly enabled = !!this.clientId;

  private changed$ = new BehaviorSubject<void>(undefined);
  private accessToken: string | null = null;
  private expiresAt = 0;
  private pending: Promise<string> | null = null;
  // Bumped when the user changes or disconnects, so a refresh that was in
  // flight at that moment cannot cache its token afterwards.
  private generation = 0;

  constructor() {
    this.auth.user$.pipe(
      map(user => user?.id ?? null),
      distinctUntilChanged(),
    ).subscribe(() => this.reset());
  }

  // user$ emits the user without roles first and again once they load.
  // user$ re-emits on every realtime change to users or user_roles; only a
  // different GM (or the role arriving) is worth reading the row again.
  connected$: Observable<boolean> = combineLatest([
    this.auth.user$.pipe(
      map(user => this.enabled && user?.isGM ? user.id as string : null),
      distinctUntilChanged(),
    ),
    this.changed$,
  ]).pipe(
    switchMap(([userId]) => userId
      ? from(this.readToken(userId)).pipe(map(token => !!token))
      : of(false)),
    distinctUntilChanged(),
    shareReplay(1),
  );


  async connect(): Promise<void> {
    const verifier = randomString(64);
    const state = randomString(16);
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));

    sessionStorage.setItem(PKCE_KEY, JSON.stringify({ verifier, state }));

    const query = new URLSearchParams({
      client_id: this.clientId,
      response_type: 'code',
      redirect_uri: spotifyRedirectUri(),
      scope: SPOTIFY_SCOPES,
      code_challenge_method: 'S256',
      code_challenge: base64Url(new Uint8Array(digest)),
      state,
    });

    this.navigate(`${AUTHORIZE_URL}?${query}`);
  }


  async completeConnect(params: { code?: string; state?: string; error?: string }): Promise<void> {
    let stored: { verifier: string; state: string } | null = null;
    try {
      stored = JSON.parse(sessionStorage.getItem(PKCE_KEY));
    } catch {
      stored = null;
    }
    sessionStorage.removeItem(PKCE_KEY);

    if (params.error || !params.code || !stored || !params.state || params.state !== stored.state) {
      throw new SpotifyError('failed');
    }

    const result = await this.postToken({
      grant_type: 'authorization_code',
      code: params.code,
      redirect_uri: spotifyRedirectUri(),
      client_id: this.clientId,
      code_verifier: stored.verifier,
    });
    if (!result.ok || !result.refreshToken) {
      throw new SpotifyError('failed');
    }

    const userId = await this.userId();
    const { error } = await this.api.from('spotify_connections').upsert({
      user_id: userId,
      refresh_token: result.refreshToken,
      updated_at: new Date().toISOString(),
    });
    if (error) {
      throw new SpotifyError('failed', error.message);
    }

    this.cache(result);
    this.changed$.next();
  }


  async disconnect(): Promise<void> {
    const userId = await this.userId();
    const { error } = await this.api.from('spotify_connections').delete().eq('user_id', userId);
    if (error) {
      throw new SpotifyError('failed', error.message);
    }

    this.reset();
    this.changed$.next();
  }


  async fetchApi(path: string, init?: RequestInit): Promise<Response> {
    const send = async (token: string) => {
      const headers = new Headers(init?.headers);
      headers.set('Authorization', `Bearer ${token}`);

      return fetch(`${API_URL}${path}`, { ...init, headers });
    };

    let response = await send(await this.token());
    if (response.status === 401) {
      this.accessToken = null;
      response = await send(await this.refresh());
      if (response.status === 401) {
        throw new SpotifyError('reconnect');
      }
    }

    return response;
  }


  /** A full-page redirect; a method of its own so specs can replace it. */
  protected navigate(url: string) {
    window.location.assign(url);
  }


  private async token(): Promise<string> {
    if (this.accessToken && this.expiresAt - EXPIRY_MARGIN_MS > Date.now()) {
      return this.accessToken;
    }

    return this.refresh();
  }


  private refresh(): Promise<string> {
    if (!this.pending) {
      const pending = this.doRefresh().finally(() => {
        if (this.pending === pending) {
          this.pending = null;
        }
      });
      this.pending = pending;
    }

    return this.pending;
  }


  private reset() {
    this.generation++;
    this.accessToken = null;
    this.expiresAt = 0;
    this.pending = null;
  }


  private async doRefresh(): Promise<string> {
    const generation = this.generation;
    const userId = await this.userId();
    const stored = await this.readToken(userId);
    if (!stored) {
      throw new SpotifyError('reconnect');
    }

    let result = await this.postRefresh(stored);
    if (!result.ok && result.invalidGrant) {
      // Another tab may have rotated the token in the meantime.
      const reread = await this.readToken(userId);
      if (!reread || reread === stored) {
        throw new SpotifyError('reconnect');
      }
      result = await this.postRefresh(reread);
      if (!result.ok && result.invalidGrant) {
        throw new SpotifyError('reconnect');
      }
    }
    if (!result.ok) {
      throw new SpotifyError('failed');
    }

    // A rotated refresh token is saved either way, or the connection would be lost.
    const current = generation === this.generation;
    if (current) {
      this.cache(result);
    }
    if (result.refreshToken) {
      const { error } = await this.api.from('spotify_connections')
        .update({ refresh_token: result.refreshToken, updated_at: new Date().toISOString() })
        .eq('user_id', userId);
      if (error) {
        console.error(error);
      }
    }

    if (!current) {
      throw new SpotifyError('failed');
    }

    return result.accessToken;
  }


  private postRefresh(refreshToken: string): Promise<TokenResult> {
    return this.postToken({
      grant_type: 'refresh_token',
      refresh_token: refreshToken,
      client_id: this.clientId,
    });
  }


  private async postToken(body: Record<string, string>): Promise<TokenResult> {
    let response: Response;
    try {
      response = await fetch(TOKEN_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams(body),
      });
    } catch {
      throw new SpotifyError('failed');
    }

    if (!response.ok) {
      let invalidGrant = false;
      if (response.status === 400) {
        try {
          invalidGrant = (await response.json())?.error === 'invalid_grant';
        } catch {
          invalidGrant = false;
        }
      }

      return { ok: false, invalidGrant };
    }

    const json = await response.json();

    return {
      ok: true,
      accessToken: json.access_token,
      expiresIn: json.expires_in,
      refreshToken: json.refresh_token || undefined,
    };
  }


  private cache(result: TokenResult) {
    this.accessToken = result.accessToken;
    this.expiresAt = Date.now() + result.expiresIn * 1000;
  }


  private async userId(): Promise<string> {
    const user = await firstValueFrom(this.auth.user$);
    if (!user?.id) {
      throw new SpotifyError('failed');
    }

    return user.id;
  }


  private async readToken(userId: string): Promise<string | null> {
    const { data, error } = await this.api.from('spotify_connections')
      .select('refresh_token')
      .eq('user_id', userId)
      .maybeSingle() as { data: any; error: any };
    if (error) {
      console.error(error);
      return null;
    }

    return data?.refresh_token ?? null;
  }
}
