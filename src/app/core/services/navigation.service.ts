import { Injectable, inject } from '@angular/core';
import { Event, NavigationEnd, NavigationStart, Router } from '@angular/router';
import { BehaviorSubject } from 'rxjs';

import { navGroups } from '../models/nav-groups';

/** Page title and back link for the shell's title line (old pages). */
const PAGE_LABELS = new Map<string, string>([
  ...navGroups(true).flatMap(group => group.entries).map(entry => [entry.link, entry.label] as [string, string]),
  ['/settings', 'Einstellungen'],
]);



@Injectable({
  providedIn: 'root'
})
export class NavigationService {
  private router = inject(Router);

  public pageLabel$ = new BehaviorSubject<string>(PAGE_LABELS.get('/overview')!);
  public showBackButton$ = new BehaviorSubject<boolean>(false);
  private currentBackLink = '';

  constructor() {
    this.router.events.subscribe((event: Event) => {
      // A new page starts without a way back; a detail page sets its own
      // through setPageLabel() once it knows what it shows.
      if (event instanceof NavigationStart) {
        this.currentBackLink = '';
        this.showBackButton$.next(false);
      }
      if (event instanceof NavigationEnd) {
        // Ignore the query: mention links open `/notes?note=<id>`.
        const path = event.urlAfterRedirects.split(/[?#]/)[0];
        const label = PAGE_LABELS.get(path);
        if (label) {
          this.pageLabel$.next(label);
        }
      }
    });
  }


  navigateBack() {
    this.navigateTo(this.currentBackLink);
    this.showBackButton$.next(false);
  }


  navigateTo(target: string): void {
    this.router.navigate([target]);
    this.currentBackLink = '';
  }


  setPageLabel(title: string, backLink?: string): void {
    this.pageLabel$.next(title);
    if (backLink) {
      this.showBackButton$.next(true);
      this.currentBackLink = backLink;
    } else {
      this.currentBackLink = '';
    }
  }
}
