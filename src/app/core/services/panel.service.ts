import { Injectable, Type, computed, inject, signal } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { distinctUntilChanged, map, pairwise, skip } from 'rxjs/operators';

import { AuthService } from './auth.service';
import { gmUserId } from '../../auth/models/auth-user';
import { EditNoteComponent } from '../../notes/components/edit-note/edit-note.component';

export type ToolId = 'search' | 'held' | 'dice' | 'rolls' | 'sounds' | 'notes';

export interface RulePanel {
  kind: 'rule';
  title: string;
  ruleId: string;
  personId: string;
  /** What it was opened from inside the panel (Held, a combatant); closing returns to it. */
  returnTo?: ToolPanel | ViewPanel;
}

export interface ToolPanel {
  kind: 'tool';
  tool: ToolId;
  title: string;
}

/** Something to look at that is not a form (a combatant): closes and is replaced like a tool. */
export interface ViewPanel {
  kind: 'view';
  title: string;
  component: Type<unknown>;
  props: unknown;
}

type ReturnTarget = RulePanel | ToolPanel | ViewPanel;

export type PanelContent =
  | RulePanel
  | ToolPanel
  | ViewPanel
  | { kind: 'form'; title: string; component: Type<unknown>; props: unknown; returnTo?: ReturnTarget };

const isHeldRule = (content?: PanelContent | null) =>
  content?.kind === 'rule' && content.returnTo?.kind === 'tool' && content.returnTo.tool === 'held';

const TOOL_TITLES: Record<Exclude<ToolId, 'notes'>, string> = {
  search: 'Suche',
  held: 'Held',
  dice: 'Würfeln',
  rolls: 'Würfe',
  sounds: 'Sounds',
};

/** $bp-dock in src/scss/_breakpoints.scss. */
const PANEL_DOCKED = '(min-width: 87.5em)';

/**
 * The right panel of the app shell: one tool, rule, view or edit form at a time.
 * It stays open while navigating.
 */
@Injectable({ providedIn: 'root' })
export class PanelService {
  private readonly state = signal<PanelContent | null>(null);
  private readonly formDirty = signal(false);

  readonly content = this.state.asReadonly();
  readonly rule = computed(() => {
    const current = this.state();
    return current?.kind === 'rule' ? current : null;
  });
  readonly keepHeld = computed(() => {
    const current = this.state();
    return this.activeTool() === 'held' || isHeldRule(current) ||
      (current?.kind === 'form' && isHeldRule(current.returnTo));
  });
  /** Whether a form is open, updated at once, so its current value is reliable. */
  readonly formOpen$ = new BehaviorSubject<boolean>(false);
  readonly isOpen = computed(() => this.state() !== null);
  /** Untouched note forms may be replaced or dismissed like tools. */
  readonly canDismissForm = computed(() => {
    const content = this.state();
    return content?.kind === 'form' && content.component === EditNoteComponent && !this.formDirty();
  });
  /** Whether a form can open now: another one with input in it is never replaced. */
  readonly canOpenForm = computed(() => this.state()?.kind !== 'form' || this.canDismissForm());
  readonly activeTool = computed(() => {
    const content = this.state();
    if (content?.kind === 'tool') return content.tool;
    return content?.kind === 'form' && content.component === EditNoteComponent ? 'notes' : null;
  });

  constructor() {
    const user$ = inject(AuthService).user$;
    // Signing out or in as someone else: nothing of the previous user stays.
    user$.pipe(
      map(user => user?.id ?? null),
      distinctUntilChanged(),
      skip(1),
      takeUntilDestroyed(),
    ).subscribe(() => this.setState(null));
    // An open form or view holds what the previous GM could see.
    user$.pipe(
      map(gmUserId),
      distinctUntilChanged(),
      pairwise(),
      takeUntilDestroyed(),
    ).subscribe(([previousGm]) => {
      const current = this.state();
      if (previousGm && (['form', 'view'].includes(current?.kind)
        || (current?.kind === 'rule' && current.returnTo?.kind === 'view'))) {
        this.setState(null);
      }
    });
  }

  /**
   * Shows a tool; the tool that is already shown closes the panel. Refused
   * while a changed form is open, so its unsaved input is not lost.
   */
  openTool(tool: ToolId): boolean {
    const current = this.state();
    if (current?.kind === 'form' && current.component === EditNoteComponent
      && tool === 'notes' && this.canDismissForm()) {
      this.close();
      return true;
    }
    if (current?.kind === 'form') {
      if (!this.canDismissForm()) return false;
    }
    if (tool === 'notes') {
      // The personal scratchpad is the ordinary note form; a new note has no
      // access rows, so only its author (and GMs) see it.
      return this.showForm('Neue Notiz', EditNoteComponent, {});
    }
    if (this.activeTool() === tool) {
      this.close();
    } else {
      this.setState({ kind: 'tool', tool, title: TOOL_TITLES[tool] });
    }
    return true;
  }

  /** `fromPanel`: opened from what the panel shows, so closing the rule returns to that. */
  openRule(ruleId: string, personId: string, fromPanel: boolean): boolean {
    const current = this.state();
    if (current?.kind === 'form' && !this.canDismissForm()) return false;
    const returnTo = fromPanel && (current?.kind === 'tool' || current?.kind === 'view') ? current : undefined;
    this.setState({ kind: 'rule', title: 'Regel', ruleId, personId, ...(returnTo && { returnTo }) });
    return true;
  }

  /** Shows a component that is no form; refused while a changed form is open. */
  openView(title: string, component: Type<unknown>, props: unknown = {}): boolean {
    if (this.state()?.kind === 'form' && !this.canDismissForm()) return false;
    this.setState({ kind: 'view', title, component, props });
    return true;
  }

  /**
   * Shows a form; refused while another form is open. Closing it returns to
   * the given rule, or to the view or Suche it was opened from.
   */
  openForm<T>(title: string, component: Type<unknown>, props: T = {} as T, returnTo?: RulePanel): boolean {
    const current = this.state();
    const from = current?.kind === 'view' || (current?.kind === 'tool' && current.tool === 'search') ? current : undefined;
    return this.showForm(title, component, props, returnTo ?? from);
  }

  private showForm(title: string, component: Type<unknown>, props: unknown, returnTo?: ReturnTarget): boolean {
    if (!this.canOpenForm()) {
      console.error('Can\'t open multiple forms at once.');
      return false;
    }
    this.setState({ kind: 'form', title, component, props, ...(returnTo && { returnTo }) });
    return true;
  }

  dismissRule(): void {
    if (this.rule()) this.setState(null);
  }

  close(): void {
    const current = this.state();
    if ((current?.kind === 'form' || current?.kind === 'rule') && current.returnTo) {
      this.setState(current.returnTo);
    } else {
      this.setState(null);
    }
  }

  /** For a link to a page: over the page the panel would cover it, docked it stays. */
  closeUnlessDocked(): void {
    if (!window.matchMedia(PANEL_DOCKED).matches) this.close();
  }

  setFormDirty(dirty: boolean): void {
    if (this.state()?.kind === 'form') this.formDirty.set(dirty);
  }

  private setState(content: PanelContent | null): void {
    this.formDirty.set(false);
    this.state.set(content);
    const formOpen = content?.kind === 'form';
    if (this.formOpen$.value !== formOpen) {
      this.formOpen$.next(formOpen);
    }
  }
}
