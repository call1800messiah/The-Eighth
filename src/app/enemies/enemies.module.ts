import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';

import { SharedModule } from '../shared/shared.module';
import { EnemiesRoutingModule } from './enemies-routing.module';
import { CreateNpcComponent } from './components/create-npc/create-npc.component';
import { DeleteEnemyComponent } from './components/delete-enemy/delete-enemy.component';
import { EditEnemyComponent } from './components/edit-enemy/edit-enemy.component';
import { EnemySectionComponent } from './components/enemy-section/enemy-section.component';
import { EnemyComponent } from './components/enemy/enemy.component';
import { EnemyListComponent } from './components/enemy-list/enemy-list.component';
import { RevealedEnemiesComponent } from './components/revealed-enemies/revealed-enemies.component';

/** The GM-only enemy library (#82), and the types revealed to players (#117). */
@NgModule({
  declarations: [
    CreateNpcComponent,
    DeleteEnemyComponent,
    EditEnemyComponent,
    EnemyComponent,
    EnemyListComponent,
    EnemySectionComponent,
    RevealedEnemiesComponent,
  ],
  imports: [
    CommonModule,
    SharedModule,
    EnemiesRoutingModule,
  ],
})
export class EnemiesModule { }
