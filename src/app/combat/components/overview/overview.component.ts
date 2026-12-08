import { Component, OnInit, ChangeDetectionStrategy, inject } from '@angular/core';
import { combineLatest, Observable } from 'rxjs';
import { map, take } from 'rxjs/operators';
import { faList, faMap, faPlus, faSkullCrossbones, faUsers } from '@fortawesome/free-solid-svg-icons';

import type { Combatant } from '../../models/combatant';
import { isDead, type Person } from '../../../people/models/person';
import type { AuthUser } from '../../../auth/models/auth-user';
import { CombatService } from '../../services/combat.service';
import { PopoverService } from '../../../core/services/popover.service';
import { AddPersonAsCombatantComponent } from '../add-person-as-combatant/add-person-as-combatant.component';
import { PeopleService } from '../../../people/services/people.service';
import { environment } from '../../../../environments/environment';
import { AddEnemiesComponent } from '../add-enemies/add-enemies.component';
import { EnemySchemaService } from '../../../core/services/enemy-schema.service';
import { AuthService } from '../../../core/services/auth.service';



@Component({
  selector: 'app-overview',
  templateUrl: './overview.component.html',
  styleUrls: ['./overview.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false
})
export class OverviewComponent implements OnInit {
  private auth = inject(AuthService);
  private enemySchema = inject(EnemySchemaService);
  private combatService = inject(CombatService);
  private peopleService = inject(PeopleService);
  private popover = inject(PopoverService);

  combatants$: Observable<Combatant[]>;
  /** GM with a game system that has an enemy schema; follows user$ because the role arrives late (#92). */
  canAddEnemies$: Observable<boolean>;
  displayAsBox: boolean;
  faList = faList;
  faMap = faMap;
  faPlus = faPlus;
  faSkullCrossbones = faSkullCrossbones;
  faUsers = faUsers;
  newCombatant = '';
  people: Person[];
  user: AuthUser;
  showAsList = false;
  showMap = false;

  constructor() {
    this.combatants$ = this.combatService.getCombatants();
    this.displayAsBox = environment.tenant === 'tde5';
    this.showAsList = localStorage.getItem('combat-show-as-list') === 'true';
    this.showMap = localStorage.getItem('combat-show-map') === 'true';
    this.user = this.auth.user;
    this.canAddEnemies$ = combineLatest([this.auth.user$, this.enemySchema.schema$]).pipe(
      map(([user, schema]) => !!user?.isGM && !!schema && typeof schema !== 'string'),
    );
  }

  ngOnInit(): void {}



  addCombatant() {
    if (this.newCombatant !== '') {
      this.combatService.addCombatant(this.newCombatant);
      this.newCombatant = '';
    }
  }



  showAddPersonDialog() {
    combineLatest([
      this.peopleService.getPeople().pipe(
        map((people) => people.filter(person => !isDead(person))),
      ),
      this.combatService.getIdsOfPeopleInFight(),
    ]).pipe(
      map(([people, selected]) => ({ people, selected })),
      take(1),
    ).subscribe((data) => {
      this.popover.showPopover(
        'Kämpfer hinzufügen',
        AddPersonAsCombatantComponent,
        data,
      );
    });
  }


  showAddEnemiesDialog() {
    this.popover.showPopover('Gegner hinzufügen', AddEnemiesComponent, {});
  }


  toggleDisplayStyle() {
    this.showAsList = !this.showAsList;
    localStorage.setItem('combat-show-as-list', this.showAsList.toString());
    this.setShowMap(false);
  }


  toggleMap() {
    this.setShowMap(!this.showMap);
  }


  private setShowMap(show: boolean) {
    this.showMap = show;
    localStorage.setItem('combat-show-map', show.toString());
  }
}
