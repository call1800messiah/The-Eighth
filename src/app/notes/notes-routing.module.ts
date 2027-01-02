import { NgModule } from '@angular/core';
import { Routes, RouterModule } from '@angular/router';

import { AuthGuardService } from '../core/services/auth-guard.service';
import { ListNotesComponent } from './components/list-notes/list-notes.component';



const routes: Routes = [{
  canActivateChild: [AuthGuardService],
  path: '',
  children: [
    {
      path: '',
      component: ListNotesComponent,
    }
  ]
}];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule]
})
export class NotesRoutingModule { }
