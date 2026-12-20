import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { UntypedFormControl, UntypedFormGroup, Validators } from '@angular/forms';
import { map } from 'rxjs/operators';

import { AuthService } from '../../../core/services/auth.service';
import { CampaignService } from '../../../overview/services/campaign.service';

const ERRORS = {
  invalid: 'E-Mail oder Passwort stimmen nicht.',
  failed: 'Anmelden hat nicht geklappt. Versuch es gleich noch einmal.',
};

@Component({
  selector: 'app-login',
  templateUrl: './login.component.html',
  styleUrls: ['./login.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false
})
export class LoginComponent {
  private auth = inject(AuthService);

  protected readonly campaignName = toSignal(
    inject(CampaignService).getCampaignInfo().pipe(map(info => info?.name ?? '')),
    { initialValue: '' },
  );
  protected readonly error = signal<string | null>(null);
  protected readonly busy = signal(false);

  loginForm = new UntypedFormGroup({
    email: new UntypedFormControl('', Validators.required),
    password: new UntypedFormControl('', Validators.required),
  });

  async login(): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    const result = await this.auth.login(this.loginForm.value.email, this.loginForm.value.password);
    this.busy.set(false);
    this.error.set(result === 'ok' ? null : ERRORS[result]);
  }
}
