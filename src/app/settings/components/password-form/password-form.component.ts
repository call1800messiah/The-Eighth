import { ChangeDetectionStrategy, Component, inject, output, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, Validators } from '@angular/forms';

import { AccountService, PasswordResult } from '../../../core/services/account.service';
import { AuthService } from '../../../core/services/auth.service';

/** As the auth server's own minimum (minimum_password_length). */
const MIN_LENGTH = 6;

const ERRORS: Record<Exclude<PasswordResult, 'ok'>, string> = {
  wrong: 'Das aktuelle Passwort stimmt nicht.',
  same: 'Das ist schon dein Passwort.',
  weak: 'Das Passwort ist zu einfach. Nimm ein längeres.',
  failed: 'Das Passwort wurde nicht geändert. Versuch es gleich noch einmal.',
};

/** Changes the viewer's own password; emits whether it was changed. */
@Component({
  selector: 'app-password-form',
  templateUrl: './password-form.component.html',
  styleUrl: './password-form.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false,
})
export class PasswordFormComponent {
  private readonly account = inject(AccountService);
  protected readonly user = toSignal(inject(AuthService).user$, { initialValue: null });

  readonly closed = output<boolean>();

  protected readonly minLength = MIN_LENGTH;
  readonly form = new FormGroup({
    current: new FormControl('', { nonNullable: true, validators: Validators.required }),
    next: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.minLength(MIN_LENGTH)] }),
    repeat: new FormControl('', { nonNullable: true, validators: Validators.required }),
  });
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);

  async save(): Promise<void> {
    if (this.busy()) return;
    const { current, next, repeat } = this.form.getRawValue();
    if (this.form.invalid) {
      this.error.set(current && next && next.length < MIN_LENGTH
        ? `Das neue Passwort braucht mindestens ${MIN_LENGTH} Zeichen.`
        : 'Bitte alle Felder ausfüllen.');
      return;
    }
    if (next !== repeat) {
      this.error.set('Die neuen Passwörter sind nicht gleich.');
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    const result = await this.account.changePassword(current, next);
    this.busy.set(false);
    if (result === 'ok') this.closed.emit(true);
    else this.error.set(ERRORS[result]);
  }
}
