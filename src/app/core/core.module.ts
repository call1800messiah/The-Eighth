import { NgModule, inject, provideAppInitializer } from '@angular/core';
import { CommonModule } from '@angular/common';
import { provideHttpClient, withInterceptorsFromDi, withXhr } from '@angular/common/http';
import { RouterModule } from '@angular/router';

import { PageNotFoundComponent } from './components/page-not-found/page-not-found.component';
import { SharedModule } from '../shared/shared.module';
import { UiEntityViewComponent } from '../shared/ui/entity-view/entity-view.component';
import { DiceModule } from '../dice/dice.module';
import { AppShellComponent } from './components/app-shell/app-shell.component';
import { LookupPanelComponent } from './components/lookup-panel/lookup-panel.component';
import { PanelComponent } from './components/panel/panel.component';
import { ToastComponent } from './components/toast/toast.component';
import { PeopleModule } from '../people/people.module';
import { CalendarService } from './calendar/calendar.service';
import { supabaseProvider } from './providers/supabase.provider';

@NgModule({
  declarations: [
    AppShellComponent,
    LookupPanelComponent,
    PanelComponent,
    PageNotFoundComponent,
    ToastComponent,
  ],
  exports: [
    AppShellComponent,
    PageNotFoundComponent,
    ToastComponent,
  ],
  imports: [
    CommonModule,
    DiceModule,
    PeopleModule,
    RouterModule,
    SharedModule,
    UiEntityViewComponent,
  ],
  providers: [
    provideHttpClient(withXhr(), withInterceptorsFromDi()),
    supabaseProvider,
    provideAppInitializer(() => inject(CalendarService).load()),
  ]
})
export class CoreModule { }
