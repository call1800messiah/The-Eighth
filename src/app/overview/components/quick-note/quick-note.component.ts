import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup } from '@angular/forms';

import { AuthService } from '../../../core/services/auth.service';
import { ToastService } from '../../../core/services/toast.service';
import { UserService } from '../../../core/services/user.service';
import { NotesService } from '../../../notes/services/notes.service';
import { AccessStateService } from '../../../shared/services/access-state.service';

/** A note jotted down on the Übersicht: text, category and who sees it. */
@Component({
  selector: 'app-quick-note',
  templateUrl: './quick-note.component.html',
  styleUrl: './quick-note.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false,
})
export class QuickNoteComponent {
  private readonly access = inject(AccessStateService);
  private readonly auth = inject(AuthService);
  private readonly notes = inject(NotesService);
  private readonly toast = inject(ToastService);
  private readonly users = toSignal(inject(UserService).getUsers(), { initialValue: [] });

  /** Those in use, to choose from. */
  readonly categories = input<string[]>([]);

  readonly form = new FormGroup({
    content: new FormControl('', { nonNullable: true }),
    category: new FormControl('', { nonNullable: true }),
    shared: new FormControl(false, { nonNullable: true }),
  });
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  /** The other players: GMs see every note, agents are never shared with. */
  protected readonly players = computed(() => this.users()
    .filter(user => !user.isGM && !user.isAssistant && user.id !== this.auth.user?.id)
    .map(user => user.id));

  async save(): Promise<void> {
    const { content, category, shared } = this.form.getRawValue();
    const owner = this.auth.user?.id;
    if (this.busy() || !owner || !content.trim()) return;
    this.busy.set(true);
    this.error.set(null);
    const { success, id } = await this.notes.store({ title: '', content, category: category.trim(), owner });
    if (success) this.form.reset();
    else this.error.set('Die Notiz wurde nicht gespeichert.');
    // Sharing comes second, so a failure leaves a private note, never a lost one.
    if (success && shared && this.players().length && !(id && await this.access.changeMany('note', [id], this.players(), []))) {
      this.toast.show('Die Notiz ist gespeichert, aber nur für dich und die Spielleitung sichtbar.');
    }
    this.busy.set(false);
  }
}
