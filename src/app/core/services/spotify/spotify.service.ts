import { Injectable, inject } from '@angular/core';
import { Observable, firstValueFrom } from 'rxjs';

import { SpotifyMeta, SpotifyRef, spotifyUri, spotifyUrl } from '../../../shared/markdown/spotify-links';
import { SpotifyAuthService, SpotifyError, SpotifyErrorCode } from './spotify-auth.service';

const OEMBED_URL = 'https://open.spotify.com/oembed';

const MESSAGES: Record<SpotifyErrorCode, string> = {
  'no-device': 'Öffne Spotify auf diesem Gerät',
  'premium-required': 'Spotify Premium erforderlich',
  'reconnect': 'Spotify neu verbinden',
  'failed': 'Spotify hat nicht geantwortet',
};


export function spotifyErrorMessage(code: SpotifyErrorCode): string {
  return MESSAGES[code];
}


/** Spotify's `error.reason` from an error response, if the body has one. */
async function errorReason(response: Response): Promise<string | undefined> {
  try {
    return (await response.json())?.error?.reason;
  } catch {
    return undefined;
  }
}


@Injectable({
  providedIn: 'root'
})
export class SpotifyService {
  private auth = inject(SpotifyAuthService);

  connected$: Observable<boolean> = this.auth.connected$;


  async play(ref: SpotifyRef): Promise<void> {
    const deviceId = await this.device();
    const uri = spotifyUri(ref);
    const body = ref.kind === 'track' ? { uris: [uri] } : { context_uri: uri };

    await this.send(`/me/player/play?device_id=${encodeURIComponent(deviceId)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    await this.repeat(ref.kind === 'track' ? 'track' : 'context', deviceId);
  }


  /**
   * Scene music loops: a track on its own, an album or playlist as a whole.
   * Repeat is a setting of the player, so every play sets it again and a
   * looping track never carries over into the next album. The music is
   * already playing by now, so a failure here is not worth an error.
   */
  private async repeat(state: 'track' | 'context', deviceId: string): Promise<void> {
    try {
      await this.request(`/me/player/repeat?state=${state}&device_id=${encodeURIComponent(deviceId)}`, { method: 'PUT' });
    } catch {
      // Playback started; looping is a bonus.
    }
  }


  async queue(ref: SpotifyRef): Promise<void> {
    const deviceId = await this.device();

    await this.send(
      `/me/player/queue?uri=${encodeURIComponent(spotifyUri(ref))}&device_id=${encodeURIComponent(deviceId)}`,
      { method: 'POST' },
    );
  }


  async lookup(ref: SpotifyRef): Promise<SpotifyMeta | null> {
    if (await firstValueFrom(this.connected$)) {
      const meta = await this.lookupApi(ref);
      if (meta) {
        return meta;
      }
    }

    return this.lookupOembed(ref);
  }


  private async lookupApi(ref: SpotifyRef): Promise<SpotifyMeta | null> {
    try {
      const path = ref.kind === 'playlist'
        ? `/playlists/${ref.id}?fields=name,owner(display_name)`
        : `/${ref.kind}s/${ref.id}`;
      const response = await this.auth.fetchApi(path);
      if (!response.ok) {
        return null;
      }

      const json = await response.json();
      if (!json?.name) {
        return null;
      }
      const subtitle = ref.kind === 'playlist'
        ? json.owner?.display_name ?? ''
        : (json.artists ?? []).map((artist: any) => artist.name).join(', ');

      return { title: json.name, subtitle };
    } catch {
      return null;
    }
  }


  private async lookupOembed(ref: SpotifyRef): Promise<SpotifyMeta | null> {
    try {
      const response = await fetch(`${OEMBED_URL}?url=${encodeURIComponent(spotifyUrl(ref))}`);
      if (!response.ok) {
        return null;
      }

      const json = await response.json();

      return json?.title ? { title: json.title, subtitle: '' } : null;
    } catch {
      return null;
    }
  }


  /** The active device, or else the first computer. */
  private async device(): Promise<string> {
    const response = await this.request('/me/player/devices');
    if (!response.ok) {
      throw new SpotifyError('failed');
    }

    let devices: any[] = [];
    try {
      devices = (await response.json())?.devices ?? [];
    } catch {
      throw new SpotifyError('failed');
    }

    const device = devices.find(d => d.is_active) ?? devices.find(d => d.type === 'Computer');
    if (!device?.id) {
      throw new SpotifyError('no-device');
    }

    return device.id;
  }


  private async send(path: string, init: RequestInit): Promise<void> {
    const response = await this.request(path, init);
    if (response.ok) {
      return;
    }

    // Spotify also answers 403 for commands it refuses for other reasons
    // (a device that blocks remote control), so only its reason tells.
    const reason = await errorReason(response);
    if (response.status === 403 && reason === 'PREMIUM_REQUIRED') {
      throw new SpotifyError('premium-required');
    }
    if (response.status === 404 && reason === 'NO_ACTIVE_DEVICE') {
      throw new SpotifyError('no-device');
    }

    throw new SpotifyError('failed');
  }


  private async request(path: string, init?: RequestInit): Promise<Response> {
    try {
      return await this.auth.fetchApi(path, init);
    } catch (error) {
      throw error instanceof SpotifyError ? error : new SpotifyError('failed');
    }
  }
}
