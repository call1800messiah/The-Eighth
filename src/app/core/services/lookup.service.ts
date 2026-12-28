import { Injectable, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { distinctUntilChanged, map, skip } from 'rxjs/operators';

import { AuthService } from './auth.service';
import { PanelService } from './panel.service';
import { ToastService } from './toast.service';
import { LookupRef, LookupType, lookupKey } from '../models/lookup';

/**
 * What Suche holds while the panel shows something else, is closed, or the
 * page changes: the query, the chosen chip and the trail of opened entries.
 */
@Injectable({ providedIn: 'root' })
export class LookupService {
  private readonly panel = inject(PanelService);
  private readonly toast = inject(ToastService);

  readonly query = signal('');
  readonly chip = signal<LookupType | null>(null);
  readonly trail = signal<readonly LookupRef[]>([]);
  readonly current = computed(() => this.trail().at(-1) ?? null);
  /** Counts up whenever the search field should take the focus. */
  readonly focusRequests = signal(0);

  constructor() {
    // Names from the previous user's search must not stay for the next one,
    // nor a GM's for the same person as a player.
    inject(AuthService).user$.pipe(
      map(user => `${user?.id}|${!!user?.isGM}`),
      distinctUntilChanged(),
      skip(1),
      takeUntilDestroyed(),
    ).subscribe(() => {
      this.query.set('');
      this.chip.set(null);
      this.trail.set([]);
    });
  }

  /** Ctrl+K: the search field, ready to type; never closes the panel. */
  openSearch(): boolean {
    if (!this.show()) return false;
    this.trail.set([]);
    this.focusRequests.update(count => count + 1);
    return true;
  }

  /**
   * Opens an entry in the panel: at the end of the trail for a link inside
   * the panel, else as a new trail. An entry already on the trail is gone
   * back to, so walking in circles does not grow it.
   */
  open(ref: LookupRef, { extend = false } = {}): boolean {
    if (!this.show()) return false;
    const trail = extend ? this.trail() : [];
    const known = trail.findIndex(step => lookupKey(step) === lookupKey(ref));
    this.trail.set(known >= 0 ? trail.slice(0, known + 1) : [...trail, ref]);
    return true;
  }

  back(): void {
    this.trail.update(trail => trail.slice(0, -1));
  }

  /** Back to one step of the trail; -1 is the list of results. */
  goTo(index: number): void {
    this.trail.update(trail => trail.slice(0, index + 1));
  }

  private show(): boolean {
    if (this.panel.activeTool() === 'search' || this.panel.openTool('search')) return true;
    this.toast.show('Erst das Formular speichern oder abbrechen.');
    return false;
  }
}
