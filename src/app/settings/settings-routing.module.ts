import { NgModule } from '@angular/core';
import { Routes, RouterModule } from '@angular/router';

import { AuthGuardService } from '../core/services/auth-guard.service';
import { SettingsComponent } from './components/settings/settings.component';
import { SpotifyCallbackComponent } from './components/spotify-callback/spotify-callback.component';

const routes: Routes = [
  {
    canActivateChild: [AuthGuardService],
    path: '',
    children: [
      {
        path: '',
        component: SettingsComponent,
      }
    ]
  },
  {
    canActivate: [AuthGuardService],
    path: 'spotify',
    component: SpotifyCallbackComponent,
  },
];

@NgModule({
  imports: [RouterModule.forChild(routes)],
  exports: [RouterModule]
})
export class SettingsRoutingModule { }
