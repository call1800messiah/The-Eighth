import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { map } from 'rxjs/operators';

import { AuthService } from '../../../core/services/auth.service';
import { SpotifyAuthService, SpotifyError } from '../../../core/services/spotify/spotify-auth.service';
import { spotifyErrorMessage } from '../../../core/services/spotify/spotify.service';
import { ToastService } from '../../../core/services/toast.service';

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
  private toast = inject(ToastService);

  busy = false;
  connected$ = this.spotify.connected$;
  enabled = this.spotify.enabled;
  isGM$ = this.auth.user$.pipe(map(user => !!user?.isGM));


  async connect() {
    this.busy = true;
    try {
      await this.spotify.connect();
    } catch (error) {
      this.fail(error);
    } finally {
      this.busy = false;
    }
  }


  async disconnect() {
    this.busy = true;
    try {
      await this.spotify.disconnect();
    } catch (error) {
      this.fail(error);
    } finally {
      this.busy = false;
    }
  }


  private fail(error: unknown) {
    this.toast.show(spotifyErrorMessage(error instanceof SpotifyError ? error.code : 'failed'));
  }
}
