import {
  ChangeDetectionStrategy, Component, ComponentRef, HostListener, OnDestroy, ViewContainerRef,
  computed, effect, inject, signal, viewChild,
} from '@angular/core';
import { Subscription } from 'rxjs';

import { PanelService } from '../../services/panel.service';
import type { PopoverChild } from '../../../shared/models';

/**
 * The right panel: a rule, the open tool, a view, or an edit form that PopoverService opened.
 * The shell overlays it below the docking breakpoint.
 */
@Component({
  selector: 'app-panel',
  templateUrl: './panel.component.html',
  styleUrl: './panel.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager, // old pages and forms inside rely on it
  standalone: false,
})
export class PanelComponent implements OnDestroy {
  protected readonly panel = inject(PanelService);

  private readonly formHost = viewChild('formHost', { read: ViewContainerRef });
  private form: ComponentRef<unknown> | null = null;
  private formDirtySubscription = new Subscription();

  constructor() {
    effect(() => {
      if (this.panel.activeTool() === 'sounds') {
        this.soundsKept.set(true);
      }
    });
    effect(() => {
      const content = this.panel.content();
      const host = this.formHost();
      if ((content?.kind !== 'popover' && content?.kind !== 'view') || !host) {
        this.clearForm();
        return;
      }
      this.clearForm();
      this.form = host.createComponent(content.component);
      const child = this.form.instance as PopoverChild;
      this.form.setInput('props', content.props);
      child.dismissPopover.subscribe(() => this.panel.close());
      this.formDirtySubscription = child.dirtyChange?.subscribe(dirty => this.panel.setFormDirty(dirty))
        ?? new Subscription();
      this.form.changeDetectorRef.detectChanges();
    });
  }

  /** Sounds stay mounted once opened, so music plays on while the panel shows something else or is closed. */
  protected readonly soundsMounted = computed(() => this.panel.activeTool() === 'sounds' || this.soundsKept());
  private readonly soundsKept = signal(false);

  @HostListener('document:keydown.escape', ['$event'])
  onEscape(event: Event): void {
    // Pristine note forms close like tools; changed forms keep their input.
    // Something above the panel may already have handled Escape.
    if ((this.panel.content()?.kind === 'popover' && !this.panel.canDismissForm()) || event.defaultPrevented) {
      return;
    }
    this.close();
  }

  close(): void {
    this.panel.close();
  }

  ngOnDestroy(): void {
    this.clearForm();
  }

  private clearForm(): void {
    this.formDirtySubscription.unsubscribe();
    this.formDirtySubscription = new Subscription();
    this.form?.destroy();
    this.form = null;
  }
}
