import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { map } from 'rxjs/operators';

import { AuthService } from '../../../core/services/auth.service';
import { SpotifyAuthService } from '../../../core/services/spotify/spotify-auth.service';

/** GM settings: the Spotify connection. */
@Component({
  selector: 'app-settings',
  templateUrl: './settings.component.html',
  styleUrls: ['./settings.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class SettingsComponent {
  private auth = inject(AuthService);
  private spotify = inject(SpotifyAuthService);

  busy = false;
  connected$ = this.spotify.connected$;
  enabled = this.spotify.enabled;
  isGM$ = this.auth.user$.pipe(map(user => !!user?.isGM));


  async connect() {
    this.busy = true;
    try {
      await this.spotify.connect();
    } finally {
      this.busy = false;
    }
  }


  async disconnect() {
    this.busy = true;
    try {
      await this.spotify.disconnect();
    } finally {
      this.busy = false;
    }
  }
}
