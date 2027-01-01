import { Component, ChangeDetectionStrategy, inject, signal } from '@angular/core';

import { DiceRollerService } from '../../services/dice-roller.service';
import { RulesService } from '../../../rules/services/rules.service';
import { Die } from '../../enums/die.enum';

/** The Würfeln tool's hit location: a W20 and the zone from rules.json. */
@Component({
  selector: 'app-hit-location-die',
  templateUrl: './hit-location-die.component.html',
  styleUrls: ['./hit-location-die.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false
})
export class HitLocationDieComponent {
  private dice = inject(DiceRollerService);

  readonly current = signal(0);
  readonly hit = signal('');
  private locations: Record<string, string> = {};

  constructor() {
    inject(RulesService).getRulesConfig().then(rules => {
      this.locations = rules.hitLocations ?? {};
    });
  }

  roll(): void {
    const value = this.dice.rollDice(1, Die.D20)[0];
    this.current.set(value);
    this.hit.set(this.locations[value] ?? '');
  }
}
