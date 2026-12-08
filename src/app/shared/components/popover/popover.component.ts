import { Component, OnInit, Type, ViewChild, ViewContainerRef, ChangeDetectionStrategy, inject } from '@angular/core';
import { faArrowLeft } from '@fortawesome/free-solid-svg-icons';
import { Observable } from 'rxjs';
import { distinctUntilChanged, map, pairwise } from 'rxjs/operators';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import type { PopoverChild } from '../../models';
import { PopoverService } from '../../../core/services/popover.service';
import { AuthService } from '../../../core/services/auth.service';
import { gmUserId } from '../../../auth/models/auth-user';



@Component({
  selector: 'app-popover',
  templateUrl: './popover.component.html',
  styleUrls: ['./popover.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false
})
export class PopoverComponent implements OnInit {
  private popover = inject(PopoverService);

  faArrowLeft = faArrowLeft;
  pageLabel$: Observable<string>;
  visible$: Observable<boolean>;
  @ViewChild('popoverHost', { read: ViewContainerRef }) appPopoverHost: ViewContainerRef;

  constructor() {
    this.visible$ = this.popover.isPopoverVisible$;
    this.pageLabel$ = this.popover.popoverTitle$;
    // An open editor holds a snapshot of its enemy, independent of the list.
    inject(AuthService).user$.pipe(
      map(gmUserId),
      distinctUntilChanged(),
      pairwise(),
      takeUntilDestroyed(),
    ).subscribe(([previousGm]) => {
      if (previousGm && this.popover.isPopoverVisible$.value) this.dismissPopover();
    });
  }

  ngOnInit(): void {
    this.popover.popoverComponent$.subscribe(([component, data]) => {
      if (component) {
        this.initializeChildComponent(component, data);
      }
    });
  }


  dismissPopover() {
    this.appPopoverHost.clear();
    this.popover.dismissPopover();
  }


  private initializeChildComponent(component: Type<unknown>, data) {
    this.appPopoverHost.clear();
    const child = this.appPopoverHost.createComponent(component).instance as PopoverChild;
    child.props = data;
    child.dismissPopover.subscribe(() => {
      this.dismissPopover();
    });
  }
}
