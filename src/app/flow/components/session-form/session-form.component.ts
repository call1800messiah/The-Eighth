import { ChangeDetectionStrategy, Component, OnInit, inject, input, output, signal } from '@angular/core';
import { FormControl, FormGroup, Validators } from '@angular/forms';

import type { Flow } from '../../models';
import { FlowService } from '../../services/flow.service';

/** Title and date of a session, edited where they stand; without a flow, a new one. */
@Component({
  selector: 'app-session-form',
  templateUrl: './session-form.component.html',
  styleUrl: './session-form.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false,
})
export class SessionFormComponent implements OnInit {
  private readonly flows = inject(FlowService);

  readonly flow = input<Flow | null>(null);
  /** The id of the stored session. */
  readonly saved = output<string>();
  readonly cancelled = output<void>();

  readonly form = new FormGroup({
    title: new FormControl('', { nonNullable: true }),
    date: new FormControl('', { nonNullable: true, validators: Validators.required }),
  });
  protected readonly saving = signal(false);
  protected readonly failed = signal(false);

  ngOnInit(): void {
    const flow = this.flow();
    this.form.setValue({ title: flow?.title ?? '', date: toInputDate(flow?.date ?? new Date()) });
  }

  async save(): Promise<void> {
    if (this.form.invalid || this.saving()) return;
    const { title, date } = this.form.getRawValue();
    this.saving.set(true);
    // `date` goes to the database as the day itself, as the date field gives it.
    const result = await this.flows.storeFlow({ title: title.trim(), date } as unknown as Partial<Flow>, this.flow()?.id);
    this.saving.set(false);
    this.failed.set(!result.success);
    if (result.success && result.id) this.saved.emit(result.id);
  }
}

function toInputDate(date: Date): string {
  const two = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}
