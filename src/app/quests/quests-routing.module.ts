import { NgModule } from '@angular/core';
import { Routes, RouterModule } from '@angular/router';

import { AuthGuardService } from '../core/services/auth-guard.service';
import { QuestListComponent } from './components/quest-list/quest-list.component';
import { QuestComponent } from './components/quest/quest.component';



const routes: Routes = [{
  canActivateChild: [AuthGuardService],
  path: '',
  children: [
    {
      path: ':id',
      component: QuestComponent,
    },
    {
      path: '',
      component: QuestListComponent,
    }
  ]
}];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule]
})
export class QuestsRoutingModule { }
