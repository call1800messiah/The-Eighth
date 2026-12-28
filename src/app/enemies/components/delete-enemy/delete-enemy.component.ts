import { ChangeDetectionStrategy, ChangeDetectorRef, Component, EventEmitter, Input, Output, inject } from '@angular/core';
import { Router } from '@angular/router';

import type { Enemy } from '../../models/enemy';
import type { PopoverChild } from '../../../shared';
import { EnemyService } from '../../services/enemy.service';

/**
 * Deletes an enemy. A base with variants asks what happens to them: delete
 * them too, or keep them as standalone enemies with their resolved stats.
 */
@Component({
  selector: 'app-delete-enemy',
  templateUrl: './delete-enemy.component.html',
  styleUrl: './delete-enemy.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class DeleteEnemyComponent implements PopoverChild {
  private enemyService = inject(EnemyService);
  private router = inject(Router);
  private cdr = inject(ChangeDetectorRef);

  @Input() props: { enemy: Enemy };
  @Output() dismissPopover = new EventEmitter<boolean>();

  busy = false;
  failed = false;
  variants: 'delete' | 'flatten' = 'flatten';


  async delete(): Promise<void> {
    if (this.busy) return;
    const enemy = this.props.enemy;
    this.busy = true;
    this.failed = !(await this.enemyService.delete(enemy, this.variants));
    this.busy = false;
    this.cdr.markForCheck();
    if (this.failed) return;
    this.dismissPopover.emit(true);
    this.router.navigate(enemy.base ? ['/enemies', enemy.base.id] : ['/enemies']);
  }
}
