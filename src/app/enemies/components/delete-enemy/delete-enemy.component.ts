import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output, inject } from '@angular/core';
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
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class DeleteEnemyComponent implements PopoverChild {
  private enemyService = inject(EnemyService);
  private router = inject(Router);

  @Input() props: { enemy: Enemy };
  @Output() dismissPopover = new EventEmitter<boolean>();

  deleteDisabled = true;
  failed = false;
  variants: 'delete' | 'flatten' = 'flatten';


  toggleDelete(): void {
    this.deleteDisabled = !this.deleteDisabled;
  }


  async delete(): Promise<void> {
    const enemy = this.props.enemy;
    this.failed = !(await this.enemyService.delete(enemy, this.variants));
    if (this.failed) return;
    this.dismissPopover.emit(true);
    this.router.navigate(enemy.base ? ['/enemies', enemy.base.id] : ['/enemies']);
  }
}
