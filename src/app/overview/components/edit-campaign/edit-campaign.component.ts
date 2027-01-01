import { ChangeDetectionStrategy, Component, EventEmitter, Input, OnInit, Output, inject, signal } from '@angular/core';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import type { InGameDate } from '@the-eighth/fantasy-calendar';

import type { PopoverChild } from '../../../shared/models/popover-child';
import { INT4_MAX } from '../../../shared/utils/int4';
import type { CampaignData } from '../../models/campaign-data';
import { CampaignService } from '../../services/campaign.service';

const wholeNumber = [Validators.min(-INT4_MAX), Validators.max(INT4_MAX), Validators.pattern(/^-?\d+$/)];

/** The campaign values of the facts line, edited in its place (GM). The name is under Einstellungen. */
@Component({
  selector: 'app-edit-campaign',
  templateUrl: './edit-campaign.component.html',
  styleUrl: './edit-campaign.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false
})
export class EditCampaignComponent implements OnInit, PopoverChild {
  private readonly campaignService = inject(CampaignService);

  @Input() props: CampaignData;
  @Output() dismissPopover = new EventEmitter<boolean>();

  readonly campaignForm = new FormGroup({
    captain: new FormControl<string | null>(null),
    crewcount: new FormControl<number | null>(null, wholeNumber),
    date: new FormControl<InGameDate | null>(null),
    ship: new FormControl<string | null>(null),
    staminaReduction: new FormControl<number | null>(null, wholeNumber),
    xp: new FormControl<number | null>(null, wholeNumber),
  });
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  /** The user discarded the old date text; cleared on save. */
  discardedLegacy = false;

  /** A campaign that has a date keeps one. */
  get dateRequired(): boolean {
    return !!this.props?.date || this.discardedLegacy;
  }

  ngOnInit(): void {
    this.campaignForm.patchValue(this.props);
  }

  async save(): Promise<void> {
    if (this.busy()) return;
    if (this.campaignForm.invalid) {
      this.campaignForm.markAllAsTouched();
      const { crewcount, staminaReduction, xp } = this.campaignForm.controls;
      // The date says itself what is wrong with it.
      this.error.set([crewcount, staminaReduction, xp].some(control => control.invalid) ? 'Bitte nur ganze Zahlen eingeben.' : null);
      return;
    }
    // Only what was edited: another GM may have changed the rest meanwhile.
    const changes: Partial<CampaignData> = Object.fromEntries(Object.entries(this.campaignForm.controls)
      .filter(([, control]) => control.dirty)
      .map(([key, control]) => [key, typeof control.value === 'string' ? control.value.trim() || null : control.value]));
    if (this.discardedLegacy) changes.dateLegacy = null;
    if (!Object.keys(changes).length) {
      this.dismissPopover.emit(false);
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    const { success } = await this.campaignService.store(changes, this.props.id);
    this.busy.set(false);
    if (success) this.dismissPopover.emit(true);
    else this.error.set('Die Kampagne wurde nicht gespeichert.');
  }
}
