import { ChangeDetectionStrategy, Component, OnInit, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';

import { SpotifyAuthService, SpotifyError } from '../../../core/services/spotify/spotify-auth.service';
import { spotifyErrorMessage } from '../../../core/services/spotify/spotify.service';
import { ToastService } from '../../../core/services/toast.service';

/**
 * The redirect URI registered at Spotify. Finishes the connection from the
 * query, then moves on to the settings page without keeping the code in the
 * history.
 */
@Component({
  selector: 'app-spotify-callback',
  templateUrl: './spotify-callback.component.html',
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class SpotifyCallbackComponent implements OnInit {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private spotify = inject(SpotifyAuthService);
  private toast = inject(ToastService);

  private started = false;


  async ngOnInit() {
    if (this.started) {
      return;
    }
    this.started = true;

    const params = this.route.snapshot.queryParamMap;
    try {
      await this.spotify.completeConnect({
        code: params.get('code') ?? undefined,
        state: params.get('state') ?? undefined,
        error: params.get('error') ?? undefined,
      });
    } catch (error) {
      const code = error instanceof SpotifyError ? error.code : 'failed';
      this.toast.show(spotifyErrorMessage(code));
    }
    await this.router.navigate(['/settings'], { replaceUrl: true });
  }
}
