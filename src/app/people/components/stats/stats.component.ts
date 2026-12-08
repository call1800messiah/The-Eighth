import { Component, Input, OnDestroy, OnInit, ChangeDetectionStrategy, inject } from '@angular/core';
import { Observable, Subscription, from } from 'rxjs';
import { map } from 'rxjs/operators';
import type { Person } from '../../models';
import type { Attribute } from '../../../shared';
import type { EnemySchema } from '@the-eighth/stat-blocks';
import { AuthService } from '../../../core/services/auth.service';
import { EnemySchemaService } from '../../../core/services/enemy-schema.service';
import { PopoverService } from '../../../core/services/popover.service';
import { EditAttacksComponent } from '../edit-attacks/edit-attacks.component';

@Component({
  selector: 'app-stats',
  templateUrl: './stats.component.html',
  styleUrl: './stats.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false
})
export class StatsComponent implements OnDestroy, OnInit {
  private auth = inject(AuthService);
  private schemas = inject(EnemySchemaService);
  private popover = inject(PopoverService);

  @Input() person$: Observable<Person>;
  attributes$: Observable<Attribute[]>;
  person: Person;
  /** The stat block fields, to show combat_stats (attacks, GS, ...) the way enemies show them. */
  schema$: Observable<EnemySchema | null>;
  /** The schema has an attacks group, so attacks can be edited and shown. */
  hasAttacks(schema: EnemySchema | null): boolean {
    return !!schema?.fields.some((f) => f.key === 'attacks');
  }
  private subscription = new Subscription();

  ngOnInit() {
    this.attributes$ = this.person$.pipe(
      map((person) => person.attributes || [])
    );
    this.subscription = this.person$.subscribe((person) => this.person = person);
    this.schema$ = from(this.schemas.getSchema());
  }

  ngOnDestroy() {
    this.subscription.unsubscribe();
  }

  editAttacks(): void {
    this.popover.showPopover('Angriffe ' + this.person.name, EditAttacksComponent, this.person);
  }

  // Read auth.user on every call, not once at creation: the sidebar creates
  // this component before AuthService knows whether the user is a GM.
  isOwnerOrCan(access: string): boolean {
    const user = this.auth.user;
    return !!user && (user.isGM || user[access] || user.id === this.person.owner);
  }
}
