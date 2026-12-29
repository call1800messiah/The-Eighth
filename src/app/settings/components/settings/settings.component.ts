import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { map } from 'rxjs/operators';

import { AuthService } from '../../../core/services/auth.service';
import { SpotifyAuthService, SpotifyError } from '../../../core/services/spotify/spotify-auth.service';
import { spotifyErrorMessage } from '../../../core/services/spotify/spotify.service';
import { TextSizeService } from '../../../core/services/text-size.service';
import { ToastService } from '../../../core/services/toast.service';
import type { TextSize } from '../../../core/text-size';

/** Settings: the user's own (text size) and, for GMs, the Spotify connection. */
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

  private readonly text = inject(TextSizeService);

  readonly textSize = this.text.size;
  readonly sizes: { px: TextSize; label: string }[] = [{ px: 16, label: 'Normal' }, { px: 18, label: 'Groß' }];
  busy = false;
  connected$ = this.spotify.connected$;
  enabled = this.spotify.enabled;
  isGM$ = this.auth.user$.pipe(map(user => !!user?.isGM));


  async setTextSize(size: TextSize) {
    if (!await this.text.set(size)) {
      this.toast.show('Textgröße konnte nicht gespeichert werden.');
    }
  }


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
