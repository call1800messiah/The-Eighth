import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, Injector, afterNextRender, computed, effect, inject, input, output, signal, untracked, viewChild } from '@angular/core';

import { NgTemplateOutlet } from '@angular/common';

import { parseQuickEntry } from './quick-entry';
import type { Attribute } from '../../models/attribute';

/** Rules short codes whose colour token has another name. */
const COLOUR_FOR: Record<string, string> = { kep: 'kap' };

/** The short name shown inside the bar; the full name stays the accessible one. */
const SHORT: Record<string, string> = { lep: 'LeP', aup: 'AuP', asp: 'AsP', kep: 'KaP', kap: 'KaP', erp: 'ErP' };

/** How long a reported value is shown without being stored, e.g. because saving failed. */
const PENDING_MS = 5000;

const percent = (value: number) => `${Math.round(Math.min(Math.max(value, 0), 1) * 1000) / 10}%`;

/**
 * One energy (LeP, AuP, AsP, KaP, ErP) as the thick bar (te-tbar) used
 * everywhere: short name and current / max inside a track in the energy's
 * colour, the excess above max and the deficit below zero as overlays, − / +
 * beside it. Tapping the bar opens quick entry ("−7", "+3", "12"). Without
 * canChange it is a read-only meter. The page saves what it reports.
 * docs/design/components/EnergyBar.
 */
@Component({
  selector: 'ui-energy-bar',
  imports: [NgTemplateOutlet],
  templateUrl: './energy-bar.component.html',
  styleUrl: './energy-bar.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UiEnergyBarComponent {
  readonly attribute = input.required<Attribute>();
  readonly label = input.required<string>();
  /** − / + and quick entry. */
  readonly canChange = input(false);
  /** The new current value. */
  readonly valueChange = output<number>();

  private readonly injector = inject(Injector);
  private readonly entryInput = viewChild<ElementRef<HTMLInputElement>>('entryInput');
  /** Values reported and not stored yet, oldest first: the next tap counts on from the last one. */
  private readonly pending = signal<number[]>([]);
  private pendingTimer?: ReturnType<typeof setTimeout>;
  private readonly stored = computed(() => this.attribute().current);
  protected readonly current = computed(() => this.pending().at(-1) ?? this.stored());
  protected readonly short = computed(() => SHORT[this.attribute().type] ?? this.label());
  protected readonly colour = computed(() => COLOUR_FOR[this.attribute().type] ?? this.attribute().type);
  protected readonly entering = signal(false);
  protected readonly entry = signal('');
  protected readonly result = computed(() => parseQuickEntry(this.entry(), this.current()));

  protected readonly fill = computed(() => {
    const max = this.attribute().max;
    const current = this.current();
    return max > 0 ? percent(current / max) : '0%';
  });
  protected readonly over = computed(() => {
    const max = this.attribute().max;
    const current = this.current();
    return max > 0 && current > max ? percent((current - max) / max) : null;
  });
  protected readonly under = computed(() => {
    const max = this.attribute().max;
    const current = this.current();
    return max > 0 && current < 0 ? percent(-current / max) : null;
  });

  constructor() {
    effect(() => {
      const stored = this.stored();
      untracked(() => {
        // One of ours arrived: later ones are still under way. Any other
        // value is someone else's change, and counts instead of ours.
        const index = this.pending().indexOf(stored);
        this.pending.update(values => index < 0 ? [] : values.slice(index + 1));
      });
    });
    inject(DestroyRef).onDestroy(() => clearTimeout(this.pendingTimer));
  }

  step(by: number): void {
    this.report(this.current() + by);
  }

  openEntry(): void {
    this.entry.set('');
    this.entering.set(true);
    afterNextRender(() => this.entryInput()?.nativeElement.focus(), { injector: this.injector });
  }

  save(): void {
    const result = this.result();
    if (result === null) {
      return;
    }
    this.entering.set(false);
    this.report(result);
  }

  cancel(): void {
    this.entering.set(false);
  }

  private report(value: number): void {
    this.pending.update(values => [...values, value]);
    clearTimeout(this.pendingTimer);
    this.pendingTimer = setTimeout(() => this.pending.set([]), PENDING_MS);
    this.valueChange.emit(value);
  }
}
