import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { toSignal } from '@angular/core/rxjs-interop';

import { AuthService } from '../../../core/services/auth.service';
import { EnemySchemaService } from '../../../core/services/enemy-schema.service';
import { IconComponent } from '../../../shared/icon/icon.component';
import type { Attribute } from '../../../shared/models/attribute';
import { combatantName, healthOf, isFoe, isYours, portraitOf, seesEnergies } from '../../combatant-view';
import { DEFAULT_THRESHOLDS, POOL_ATTRIBUTES } from '../../health';
import { initials } from '../../map/geometry';
import type { Combatant } from '../../models/combatant';

/**
 * The order of the fight: rows beside the GM's map and on phones, or a strip
 * of portraits over the players' map. docs/design/components/InitiativeOrder.
 */
@Component({
  selector: 'app-initiative-order',
  imports: [IconComponent, NgTemplateOutlet],
  templateUrl: './initiative-order.component.html',
  styleUrl: './initiative-order.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InitiativeOrderComponent {
  private readonly user = toSignal(inject(AuthService).user$, { initialValue: null });

  readonly combatants = input.required<Combatant[]>();
  readonly activeId = input<string | null>(null);
  readonly layout = input<'list' | 'strip'>('list');
  /** Library images by enemy id (GM only). */
  readonly images = input<ReadonlyMap<string, string>>(new Map());
  readonly thresholds = input<number[]>([...DEFAULT_THRESHOLDS]);
  readonly opened = output<Combatant>();

  protected readonly rows = computed(() => this.combatants().map(combatant => {
    const user = this.user();
    const name = combatantName(user, combatant);
    const numbers = seesEnergies(user, combatant);
    return {
      combatant,
      name,
      initials: initials(name),
      image: portraitOf(combatant) ?? this.images().get(combatant.enemyId ?? '') ?? null,
      now: combatant.id === this.activeId(),
      own: isYours(user, combatant),
      foe: isFoe(combatant),
      bars: numbers ? bars(combatant.attributes) : [],
      health: numbers && combatant.active ? null : healthOf(combatant, this.thresholds()),
    };
  }));
}

function bars(attributes: Attribute[] | undefined): { type: string; width: string; title: string }[] {
  return POOL_ATTRIBUTES
    .map(type => attributes?.find(attribute => attribute.type === type))
    .filter((attribute): attribute is Attribute => !!attribute && attribute.max > 0)
    .map(({ type, current, max }) => ({
      type,
      width: `${Math.round(Math.min(Math.max(current / max, 0), 1) * 100)}%`,
      title: `${type.toUpperCase()} ${current} / ${max}`,
    }));
}
