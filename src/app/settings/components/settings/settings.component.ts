import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';

import { AccountService } from '../../../core/services/account.service';
import { AuthService } from '../../../core/services/auth.service';
import { NavigationService } from '../../../core/services/navigation.service';
import { SpotifyAuthService, SpotifyError } from '../../../core/services/spotify/spotify-auth.service';
import { spotifyErrorMessage } from '../../../core/services/spotify/spotify.service';
import { TextSizeService } from '../../../core/services/text-size.service';
import { ToastService } from '../../../core/services/toast.service';
import type { TextSize } from '../../../core/text-size';
import { CampaignService } from '../../../overview/services/campaign.service';
import { RulesService } from '../../../rules/services/rules.service';

/** Einstellungen: the user's own account; for GMs also Spotify, the campaign and its members. */
@Component({
  selector: 'app-settings',
  templateUrl: './settings.component.html',
  styleUrl: './settings.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false,
})
export class SettingsComponent {
  private readonly account = inject(AccountService);
  private readonly campaigns = inject(CampaignService);
  private readonly spotify = inject(SpotifyAuthService);
  private readonly text = inject(TextSizeService);
  private readonly toast = inject(ToastService);

  protected readonly user = toSignal(inject(AuthService).user$, { initialValue: null });
  protected readonly isGM = computed(() => !!this.user()?.isGM);
  protected readonly campaign = toSignal(this.campaigns.getCampaignInfo(), { initialValue: null });
  protected readonly edition = signal<number | null>(null);

  /** One at a time. */
  protected readonly editing = signal<'name' | 'password' | 'campaign' | null>(null);
  protected readonly error = signal<string | null>(null);
  readonly busy = signal(false);

  readonly textSize = this.text.size;
  readonly sizes: { px: TextSize; label: string }[] = [{ px: 16, label: 'Normal' }, { px: 18, label: 'Groß' }];
  protected readonly connected = toSignal(this.spotify.connected$, { initialValue: false });
  protected readonly enabled = this.spotify.enabled;

  constructor() {
    inject(NavigationService).setPageLabel('Einstellungen');
    inject(RulesService).getRulesConfig()
      .then(rules => this.edition.set(rules.edition ?? null))
      .catch(error => console.error(error));
  }

  edit(what: 'name' | 'password' | 'campaign' | null): void {
    this.error.set(null);
    this.editing.set(what);
  }

  // Fields, not methods: the template hands them to the shared form.
  readonly saveName = (value: string): Promise<void> => this.save(value, name => this.account.rename(name));

  readonly saveCampaignName = async (value: string): Promise<void> => {
    const campaign = this.campaign();
    if (campaign) await this.save(value, async name => (await this.campaigns.store({ name }, campaign.id)).success);
  };

  passwordClosed(changed: boolean): void {
    this.edit(null);
    if (changed) this.toast.show('Passwort geändert.');
  }

  async setTextSize(size: TextSize): Promise<void> {
    if (!await this.text.set(size)) this.toast.show('Textgröße konnte nicht gespeichert werden.');
  }

  connect(): Promise<void> {
    return this.runSpotify(() => this.spotify.connect());
  }

  disconnect(): Promise<void> {
    return this.runSpotify(() => this.spotify.disconnect());
  }

  private async save(value: string, store: (name: string) => Promise<boolean>): Promise<void> {
    const name = value.trim();
    if (this.busy()) return;
    if (!name) {
      this.error.set('Der Name darf nicht leer sein.');
      return;
    }
    this.busy.set(true);
    const saved = await store(name);
    this.busy.set(false);
    if (saved) this.edit(null);
    else this.error.set('Der Name wurde nicht gespeichert.');
  }

  private async runSpotify(action: () => Promise<void>): Promise<void> {
    this.busy.set(true);
    try {
      await action();
    } catch (error) {
      this.toast.show(spotifyErrorMessage(error instanceof SpotifyError ? error.code : 'failed'));
    } finally {
      this.busy.set(false);
    }
  }
}
