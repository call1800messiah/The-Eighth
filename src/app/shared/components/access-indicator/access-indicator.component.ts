import { Component, Input, OnChanges, OnDestroy, OnInit, SimpleChanges, ChangeDetectionStrategy, inject } from '@angular/core';
import { Subject, Subscription } from 'rxjs';
import { distinctUntilChanged, switchMap } from 'rxjs/operators';

import type { AccessControlledItem } from '../../../core/models/access-controlled-item';
import type { AuthUser } from '../../../auth/models/auth-user';
import { AuthService } from '../../../core/services/auth.service';
import { AccessStateService } from '../../services/access-state.service';



/** Old pages' access indicator; the new one is `ui-access`. Both read AccessStateService. */
@Component({
  selector: 'app-access-indicator',
  templateUrl: './access-indicator.component.html',
  styleUrls: ['./access-indicator.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false
})
export class AccessIndicatorComponent implements OnInit, OnDestroy, OnChanges {
  private auth = inject(AuthService);
  private accessStateService = inject(AccessStateService);

  @Input() item: AccessControlledItem;
  accessState = 'none';
  user: AuthUser;
  usersWithAccess: string[] = [];
  private items$ = new Subject<AccessControlledItem>();
  private subscription: Subscription;

  constructor() {
    this.user = this.auth.user;
    this.subscription = this.items$.pipe(
      distinctUntilChanged((a, b) => a.id === b.id),
      switchMap(item => this.accessStateService.watch(item)),
    ).subscribe(({ state, names }) => {
      this.accessState = state;
      this.usersWithAccess = names;
    });
  }

  ngOnInit(): void {
    if (this.item) {
      this.items$.next(this.item);
    }
  }

  ngOnDestroy(): void {
    this.subscription.unsubscribe();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['item']?.currentValue) {
      this.items$.next(changes['item'].currentValue);
    }
  }

  editAccess(event: MouseEvent) {
    event.stopImmediatePropagation();
    this.accessStateService.edit(this.item);
  }
}
