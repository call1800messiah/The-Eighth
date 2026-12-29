import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';

import { SharedModule } from '../shared/shared.module';
import { SettingsRoutingModule } from './settings-routing.module';
import { SettingsComponent } from './components/settings/settings.component';
import { SpotifyCallbackComponent } from './components/spotify-callback/spotify-callback.component';

/** Settings page (the user's own, Spotify for GMs) and the Spotify OAuth callback. */
@NgModule({
  declarations: [SettingsComponent, SpotifyCallbackComponent],
  imports: [CommonModule, SharedModule, SettingsRoutingModule],
})
export class SettingsModule { }
