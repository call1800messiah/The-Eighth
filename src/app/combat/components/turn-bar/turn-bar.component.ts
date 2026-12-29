import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';

import { AuthService } from '../../../core/services/auth.service';
import { ToastService } from '../../../core/services/toast.service';
import { IconComponent } from '../../../shared/icon/icon.component';
import { combatantName, nextOwnTurn, turnHint } from '../../combatant-view';
import type { CombatSession } from '../../models/combat-session';
import type { Combatant } from '../../models/combatant';
import { CombatService } from '../../services/combat.service';

/**
 * Round and whoever is on turn. The GM moves on with Weiter (N) and back with
 * Zurück (Shift+N); players read when their next character acts.
 * docs/design/components/TurnBar.
 */
@Component({
  selector: 'app-turn-bar',
  imports: [IconComponent],
  templateUrl: './turn-bar.component.html',
  styleUrl: './turn-bar.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown)': 'onKey($event)' },
})
export class TurnBarComponent {
  private readonly combat = inject(CombatService);
  private readonly toast = inject(ToastService);
  private readonly user = toSignal(inject(AuthService).user$, { initialValue: null });

  readonly session = input.required<CombatSession | null>();
  readonly combatants = input.required<Combatant[]>();

  protected readonly busy = signal(false);
  protected readonly confirming = signal(false);
  protected readonly isGM = computed(() => !!this.user()?.isGM);
  protected readonly canAct = computed(() => this.combatants().some(c => c.active));
  protected readonly active = computed(() => {
    const active = this.combatants().find(c => c.id === this.session()?.activeCombatantId);
    return active ? { name: combatantName(this.user(), active), initiative: active.initiative } : null;
  });
  protected readonly hint = computed(() => this.isGM() ? ''
    : turnHint(nextOwnTurn(this.user(), this.combatants(), this.session()?.activeCombatantId ?? null)));

  protected onKey(event: KeyboardEvent): void {
    if (event.key.toLowerCase() !== 'n' || event.ctrlKey || event.metaKey || event.altKey
      || event.repeat || event.defaultPrevented || !this.isGM() || isTyping(event.target)) return;
    event.preventDefault();
    void (event.shiftKey ? this.previous() : this.next());
  }

  protected next(): Promise<void> {
    return this.step(() => this.combat.nextTurn());
  }

  protected previous(): Promise<void> {
    return this.step(() => this.combat.previousTurn());
  }

  protected restart(): Promise<void> {
    this.confirming.set(false);
    return this.step(() => this.combat.restartTurns());
  }

  /** One step at a time: a second Weiter before the first is stored would skip somebody. */
  private async step(action: () => Promise<boolean>): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    try {
      if (!await action()) this.toast.show('Der Zug konnte nicht gewechselt werden.');
    } finally {
      this.busy.set(false);
    }
  }
}

function isTyping(target: EventTarget | null): boolean {
  return target instanceof HTMLElement
    && (target.isContentEditable || !!target.closest('input, textarea, select, [contenteditable="true"]'));
}
