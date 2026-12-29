import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { timer } from 'rxjs';
import { retry, tap } from 'rxjs/operators';

import { EnemyService } from '../../services/enemy.service';
import { groupByCategory } from '../enemy-list/enemy-list.component';

/** The enemy types shared with this player (#117): image cards by category, no page behind them. */
@Component({
  selector: 'app-revealed-enemies',
  templateUrl: './revealed-enemies.component.html',
  // The same cards as the library.
  styleUrl: '../enemy-list/enemy-list.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false,
})
export class RevealedEnemiesComponent {
  protected readonly failed = signal(false);
  private readonly enemies = toSignal(inject(EnemyService).getRevealedEnemies().pipe(
    tap(() => this.failed.set(false)),
    // The list already shown stays while it tries again.
    retry({
      delay: error => {
        console.error(error);
        this.failed.set(true);
        return timer(5000);
      },
    }),
  ));
  protected readonly categories = computed(() => {
    const enemies = this.enemies();
    return enemies && groupByCategory(enemies);
  });
}
