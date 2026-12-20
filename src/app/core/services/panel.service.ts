import { Injectable, Type, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { distinctUntilChanged, map, pairwise } from 'rxjs/operators';

import { AuthService } from './auth.service';
import { gmUserId } from '../../auth/models/auth-user';
import { EditNoteComponent } from '../../notes/components/edit-note/edit-note.component';

export type ToolId = 'held' | 'dice' | 'rolls' | 'sounds' | 'notes';

export type PanelContent =
  | { kind: 'tool'; tool: ToolId; title: string }
  | { kind: 'popover'; title: string; component: Type<unknown>; props: unknown };

const TOOL_TITLES: Record<Exclude<ToolId, 'notes'>, string> = {
  held: 'Held',
  dice: 'Würfeln',
  rolls: 'Würfe',
  sounds: 'Sounds',
};

/**
 * The right panel of the app shell: one tool or one popover form at a time.
 * It stays open while navigating; PopoverService opens its forms here.
 */
@Injectable({ providedIn: 'root' })
export class PanelService {
  private readonly state = signal<PanelContent | null>(null);

  readonly content = this.state.asReadonly();
  readonly isOpen = computed(() => this.state() !== null);
  readonly activeTool = computed(() => {
    const content = this.state();
    return content?.kind === 'tool' ? content.tool : null;
  });

  constructor() {
    // An open form holds a snapshot made for the previous GM (or player).
    inject(AuthService).user$.pipe(
      map(gmUserId),
      distinctUntilChanged(),
      pairwise(),
      takeUntilDestroyed(),
    ).subscribe(([previousGm]) => {
      if (previousGm && this.state()?.kind === 'popover') {
        this.close();
      }
    });
  }

  /** Shows a tool; the tool that is already shown closes the panel. */
  openTool(tool: ToolId): void {
    if (tool === 'notes') {
      // The personal scratchpad is the ordinary note form; a new note has no
      // access rows, so only its author (and GMs) see it.
      this.openPopover('Neue Notiz', EditNoteComponent);
      return;
    }
    if (this.activeTool() === tool) {
      this.close();
      return;
    }
    this.state.set({ kind: 'tool', tool, title: TOOL_TITLES[tool] });
  }

  /** Shows a form; refused while another form is open. */
  openPopover(title: string, component: Type<unknown>, props: unknown = {}): boolean {
    if (this.state()?.kind === 'popover') {
      console.error('Can\'t open multiple popovers at once.');
      return false;
    }
    this.state.set({ kind: 'popover', title, component, props });
    return true;
  }

  close(): void {
    this.state.set(null);
  }
}
