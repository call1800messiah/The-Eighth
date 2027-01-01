import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';

import { SharedModule } from '../shared/shared.module';
import { SettingsRoutingModule } from './settings-routing.module';
import { MemberTableComponent } from './components/member-table/member-table.component';
import { PasswordFormComponent } from './components/password-form/password-form.component';
import { SettingsComponent } from './components/settings/settings.component';
import { SpotifyCallbackComponent } from './components/spotify-callback/spotify-callback.component';

/** Settings page (the user's account; Spotify, campaign and members for GMs) and the Spotify OAuth callback. */
@NgModule({
  declarations: [MemberTableComponent, PasswordFormComponent, SettingsComponent, SpotifyCallbackComponent],
  imports: [CommonModule, SharedModule, SettingsRoutingModule],
})
export class SettingsModule { }
