import { InjectionToken } from '@angular/core';

import { environment } from '../../../../environments/environment';

export const SPOTIFY_SCOPES = 'user-read-playback-state user-modify-playback-state';


/** The Spotify client id of the active tenant, or null when it has none (the feature is off). */
export function spotifyClientId(): string | null {
  const env = environment as any;
  const id = env?.tenantData?.[env?.tenant]?.spotify?.clientId;

  return typeof id === 'string' && id.trim() ? id.trim() : null;
}


export function spotifyRedirectUri(): string {
  return `${location.origin}/settings/spotify`;
}


/** Injectable so specs can switch the feature on or off. */
export const SPOTIFY_CLIENT_ID = new InjectionToken<string | null>('SPOTIFY_CLIENT_ID', {
  providedIn: 'root',
  factory: () => spotifyClientId(),
});
