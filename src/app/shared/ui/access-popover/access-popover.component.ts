import { ChangeDetectionStrategy, Component, HostListener, computed, inject, input, output, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { switchMap } from 'rxjs/operators';

import { AccessStateService, MemberAccess } from '../../services/access-state.service';
import { UiAvatarComponent } from '../avatar/avatar.component';

type Choice = 'all' | 'none' | 'mixed';

const initial = (member: MemberAccess): Choice =>
  member.seen === member.total ? 'all' : member.seen === 0 ? 'none' : 'mixed';

/**
 * Access for several items at once (the gallery's selection): one row per
 * player, ticked when they see all, a dash when some, empty for none. A dash
 * stays until clicked; Übernehmen changes only the rows that were clicked, in
 * one transaction. docs/design/components/AccessPopover.
 */
@Component({
  selector: 'ui-access-popover',
  imports: [UiAvatarComponent],
  templateUrl: './access-popover.component.html',
  styleUrl: './access-popover.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UiAccessPopoverComponent {
  private readonly access = inject(AccessStateService);

  readonly entityType = input.required<string>();
  readonly ids = input.required<string[]>();
  /** Item id → owner id: an owner sees their item without a row. */
  readonly owners = input<Record<string, string>>({});
  /** true after a change was saved, false when closed without one. */
  readonly closed = output<boolean>();

  private readonly target = computed(() => [this.entityType(), this.ids(), this.owners()] as const);
  /** null when the access cannot be read: then nothing may be changed. */
  private readonly read = toSignal(
    toObservable(this.target).pipe(switchMap(([type, ids, owners]) => this.access.watchMany(type, ids, owners))),
    { initialValue: [] as MemberAccess[] | null },
  );
  protected readonly unreadable = computed(() => this.read() === null);
  protected readonly members = computed(() => this.read() ?? []);
  /**
   * Only the rows that were clicked; every other row shows what the players
   * see now, read live, so a fresh read of the access keeps the clicks.
   */
  protected readonly choices = signal<ReadonlyMap<string, Choice>>(new Map());
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  choice(member: MemberAccess): Choice {
    return this.choices().get(member.user.id) ?? initial(member);
  }

  cycle(member: MemberAccess): void {
    const next: Choice = this.choice(member) === 'all' ? 'none' : 'all';
    this.choices.update(choices => new Map(choices).set(member.user.id, next));
  }

  setAll(choice: 'all' | 'none'): void {
    this.choices.set(new Map(this.members().map(member => [member.user.id, choice])));
  }

  async apply(): Promise<void> {
    if (this.unreadable()) {
      return;
    }
    const changed = this.members().filter(member => this.choice(member) !== initial(member));
    const grant = changed.filter(member => this.choice(member) === 'all').map(member => member.user.id);
    const revoke = changed.filter(member => this.choice(member) === 'none').map(member => member.user.id);
    if (!grant.length && !revoke.length) {
      this.closed.emit(false);
      return;
    }
    this.saving.set(true);
    this.error.set(null);
    let ok = false;
    try {
      ok = await this.access.changeMany(this.entityType(), this.ids(), grant, revoke);
    } finally {
      this.saving.set(false);
    }
    if (ok) {
      this.closed.emit(true);
    } else {
      this.error.set('Der Zugriff wurde nicht geändert. Du darfst ihn vermutlich nicht bei allen gewählten Bildern regeln.');
    }
  }

  @HostListener('document:keydown.escape')
  cancel(): void {
    this.closed.emit(false);
  }
}
