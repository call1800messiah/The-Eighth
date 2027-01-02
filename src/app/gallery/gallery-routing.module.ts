import { NgModule } from '@angular/core';
import { Routes, RouterModule } from '@angular/router';

import { AuthGuardService } from '../core/services/auth-guard.service';
import { GalleryComponent } from './components/gallery/gallery.component';



const routes: Routes = [{
  canActivateChild: [AuthGuardService],
  path: '',
  children: [
    {
      path: '',
      component: GalleryComponent,
    }
  ]
}];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule]
})
export class GalleryRoutingModule { }
