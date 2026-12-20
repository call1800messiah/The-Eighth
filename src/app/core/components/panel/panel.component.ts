import {
  ChangeDetectionStrategy, Component, ComponentRef, HostListener, OnDestroy, ViewContainerRef,
  effect, inject, signal, viewChild,
} from '@angular/core';
import { BehaviorSubject } from 'rxjs';

import { PanelService } from '../../services/panel.service';
import type { PopoverChild } from '../../../shared/models';
import type { Person } from '../../../people/models/person';

/**
 * The right panel: the open tool, or an edit form that PopoverService opened.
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

  /** Held: the character chosen in the panel (the old sidebar's state). */
  protected readonly heldPerson$ = new BehaviorSubject<Person | null>(null);
  protected readonly heldPerson = signal<Person | null>(null);

  constructor() {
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

  @HostListener('document:keydown.escape')
  close(): void {
    this.panel.close();
  }

  selectHeld(person: Person): void {
    this.heldPerson.set(person);
    this.heldPerson$.next(person);
  }

  ngOnDestroy(): void {
    this.clearForm();
  }

  private clearForm(): void {
    this.form?.destroy();
    this.form = null;
  }
}
