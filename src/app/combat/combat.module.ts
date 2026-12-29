import { NgModule } from '@angular/core';

import { CombatRoutingModule } from './combat-routing.module';

/** The running fight. Its components are standalone; the routing module brings in the page. */
@NgModule({ imports: [CombatRoutingModule] })
export class CombatModule { }
