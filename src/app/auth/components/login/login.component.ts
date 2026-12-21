import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { UntypedFormControl, UntypedFormGroup, Validators } from '@angular/forms';

import { AuthService } from '../../../core/services/auth.service';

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
