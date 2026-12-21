import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';

import { IconComponent } from '../../icon/icon.component';
import { UiEnergyBarComponent } from '../energy-bar/energy-bar.component';
import { RulesService } from '../../../rules/services/rules.service';
import type { Attribute } from '../../models/attribute';

interface BarDefinition {
  type: string;
  name: string;
}

export interface EnergyChange {
  type: string;
  current?: number;
  max?: number;
}

/**
 * A character's energies: a row of bars (person page) or a stack (panel).
 * The pencil turns them into rows of current, max and ×, with
 * "+ Energie hinzufügen" for the bar attributes the character lacks. The page
 * saves what it reports. docs/design/components/EnergyBar.
 */
@Component({
  selector: 'ui-energy-strip',
  imports: [IconComponent, UiEnergyBarComponent],
  templateUrl: './energy-strip.component.html',
  styleUrl: './energy-strip.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UiEnergyStripComponent {
  readonly attributes = input.required<Attribute[]>();
  readonly layout = input<'row' | 'stack'>('row');
  /** − / + and quick entry on the bars. */
  readonly canChange = input(false);
  /** The pencil: edit max, remove and add bars. */
  readonly canEdit = input(false);
  readonly change = output<EnergyChange>();
  readonly remove = output<string>();
  readonly add = output<string>();

  private readonly definitions = signal<BarDefinition[]>([]);
  protected readonly editing = signal(false);
  protected readonly adding = signal(false);

  /** The character's bar attributes, in the rules' order. */
  protected readonly bars = computed(() => this.definitions()
    .map(definition => ({ definition, attribute: this.attributes().find(a => a.type === definition.type) }))
    .filter((bar): bar is { definition: BarDefinition; attribute: Attribute } => !!bar.attribute));
  protected readonly missing = computed(() => this.definitions()
    .filter(definition => !this.attributes().some(a => a.type === definition.type)));

  constructor() {
    inject(RulesService).getRulesConfig().then(rules => {
      this.definitions.set([...(rules.allowedAttributes ?? [])]
        .filter(attribute => attribute.displayStyle === 'bar')
        .sort((a, b) => a.order - b.order)
        .map(attribute => ({ type: attribute.shortCode, name: attribute.name })));
    }).catch(error => console.error('Loading the energies failed', error));
  }

  setCurrent(type: string, current: number): void {
    this.change.emit({ type, current });
  }

  setNumber(type: string, field: 'current' | 'max', text: string): void {
    const value = Number(text);
    // A maximum below 1 would draw no bar at all.
    if (text.trim() !== '' && Number.isSafeInteger(value) && (field === 'current' || value >= 1)) {
      this.change.emit({ type, [field]: value });
    }
  }

  addBar(type: string): void {
    this.adding.set(false);
    this.add.emit(type);
  }
}
