import { Component, Input, OnInit, ChangeDetectionStrategy, computed, inject, signal } from '@angular/core';

import { DiceRollerService } from '../../services/dice-roller.service';
import { Die } from '../../enums/die.enum';

/**
 * A row of dice of one kind in the Würfeln tool: the n-th die rolls n of
 * them. An unrolled die shows its place, so the row reads as "how many".
 */
@Component({
  selector: 'app-quick-dice',
  templateUrl: './quick-dice.component.html',
  styleUrls: ['./quick-dice.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false
})
export class QuickDiceComponent implements OnInit {
  private diceRoller = inject(DiceRollerService);

  @Input() amount: number;
  @Input() type: Die;
  /** The result per place, 0 for a die not rolled. */
  readonly rolls = signal<number[]>([]);
  readonly total = computed(() => this.rolls().reduce((sum, roll) => sum + roll, 0));

  ngOnInit(): void {
    this.rolls.set(Array.from({ length: this.amount ?? 0 }, () => 0));
  }

  roll(index: number): void {
    const result = this.diceRoller.rollDice(index + 1, this.type);
    this.rolls.set(this.rolls().map((_, i) => result[i] ?? 0));
  }
}
