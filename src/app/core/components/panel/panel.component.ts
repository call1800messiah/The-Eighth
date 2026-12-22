import {
  ChangeDetectionStrategy, Component, ComponentRef, HostListener, OnDestroy, ViewContainerRef,
  computed, effect, inject, signal, viewChild,
} from '@angular/core';

import { PanelService } from '../../services/panel.service';
import type { PopoverChild } from '../../../shared/models';

/**
 * The right panel: a rule, the open tool, or an edit form that PopoverService opened.
 * On tablets and phones the shell shows it as a sheet.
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

  constructor() {
    effect(() => {
      if (this.panel.activeTool() === 'sounds') {
        this.soundsKept.set(true);
      }
    });
    effect(() => {
      const content = this.panel.content();
      const host = this.formHost();
      if (content?.kind !== 'popover' || !host) {
        this.clearForm();
        return;
      }
      this.clearForm();
      this.form = host.createComponent(content.component);
      const child = this.form.instance as PopoverChild;
      child.props = content.props;
      child.dismissPopover.subscribe(() => this.panel.close());
      this.form.changeDetectorRef.detectChanges();
    });
  }

  /** Sounds stay mounted once opened, so music plays on while the panel shows something else or is closed. */
  protected readonly soundsMounted = computed(() => this.panel.activeTool() === 'sounds' || this.soundsKept());
  private readonly soundsKept = signal(false);

  @HostListener('document:keydown.escape', ['$event'])
  onEscape(event: Event): void {
    // Escape closes a rule or tool. A form keeps its input: it closes through its
    // own buttons or the ×. Something above the panel (an editor suggestion,
    // the lightbox) may have handled the key already.
    if (this.panel.content()?.kind === 'popover' || event.defaultPrevented) {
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
    this.form?.destroy();
    this.form = null;
  }
}
