import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';

import { SharedModule } from '../shared/shared.module';
import { EnemiesRoutingModule } from './enemies-routing.module';
import { DeleteEnemyComponent } from './components/delete-enemy/delete-enemy.component';
import { EditEnemyComponent } from './components/edit-enemy/edit-enemy.component';
import { EnemyComponent } from './components/enemy/enemy.component';
import { EnemyListComponent } from './components/enemy-list/enemy-list.component';
import { StatBlockComponent } from './components/stat-block/stat-block.component';

/** The GM-only enemy library (#82). */
@NgModule({
  declarations: [
    DeleteEnemyComponent,
    EditEnemyComponent,
    EnemyComponent,
    EnemyListComponent,
    StatBlockComponent,
  ],
  imports: [
    CommonModule,
    SharedModule,
    EnemiesRoutingModule,
  ],
  exports: [
    StatBlockComponent,
  ],
})
export class EnemiesModule { }
