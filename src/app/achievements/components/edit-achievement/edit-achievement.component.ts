import { ChangeDetectionStrategy, Component, EventEmitter, Input, OnInit, Output, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { DateTime } from 'luxon';

import type { Achievement } from '../../models/achievement';
import type { Person } from '../../../people/models/person';
import type { PopoverChild } from '../../../shared/models/popover-child';
import type { EditImageProps } from '../../../shared/models/edit-image-props';
import { AuthService } from '../../../core/services/auth.service';
import { ConfigService } from '../../../core/services/config.service';
import { ToastService } from '../../../core/services/toast.service';
import { PopoverService } from '../../../core/services/popover.service';
import { AchievementService } from '../../services/achievement.service';
import { PeopleService } from '../../../people/services/people.service';
import { EditImageComponent } from '../../../shared/components/edit-image/edit-image.component';

let count = 0;

/** An achievement's fields: on its card, or in the panel for a new one. */
@Component({
  selector: 'app-edit-achievement',
  templateUrl: './edit-achievement.component.html',
  styleUrl: './edit-achievement.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false
})
export class EditAchievementComponent implements OnInit, PopoverChild {
  private readonly achievementService = inject(AchievementService);
  private readonly auth = inject(AuthService);
  private readonly popover = inject(PopoverService);
  private readonly toast = inject(ToastService);
  private readonly allPeople = toSignal(inject(PeopleService).getPeople(), { initialValue: [] as Person[] });

  @Input() props: Partial<Achievement>;
  @Output() dismissPopover = new EventEmitter<boolean>();

  /** Several achievements can be open at once, so their field ids must differ. */
  protected readonly uid = `achievement-${++count}`;
  readonly achievementForm = new FormGroup({
    description: new FormControl('', { nonNullable: true }),
    name: new FormControl('', { nonNullable: true, validators: Validators.required }),
    /** Ids of who earned it. */
    people: new FormControl<string[]>([], { nonNullable: true }),
    // An ISO date like the <input type="date"> writes; save() parses it with fromISO.
    unlocked: new FormControl(DateTime.now().toISODate()!, { nonNullable: true, validators: Validators.required }),
  });
  /** True while a save runs, so a second click can't insert the achievement twice. */
  readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  /** Who had it when the form opened, so an NPC among them can be unticked. */
  private readonly earned = signal<readonly string[]>([]);
  protected readonly choices = computed(() =>
    this.allPeople().filter(person => person.pc || this.earned().includes(person.id)));

  ngOnInit(): void {
    if (!this.props?.id) return;
    const { description, name, people, unlocked } = this.props;
    const ids = (people ?? []).map(person => person.id);
    this.earned.set(ids);
    this.achievementForm.setValue({
      description: description ?? '',
      name: name ?? '',
      people: ids,
      unlocked: DateTime.fromJSDate(unlocked!).toISODate()!,
    });
  }

  protected has(id: string): boolean {
    return this.achievementForm.controls.people.value.includes(id);
  }

  protected toggle(id: string): void {
    const { people } = this.achievementForm.controls;
    people.setValue(this.has(id) ? people.value.filter(other => other !== id) : [...people.value, id]);
    people.markAsDirty();
  }

  /**
   * Switches to the image cropper in the panel. A new achievement is saved
   * first, since the image needs its id; unsaved edits to an existing one
   * are saved too, so they aren't lost with the form.
   */
  async editImage(): Promise<void> {
    if (this.saving()) return;
    let id = this.props?.id;
    // An existing one is edited on its card, so the panel may hold another form.
    if (id && !this.popover.canShow()) {
      this.toast.show('Erst das Formular im Panel speichern oder abbrechen.');
      return;
    }
    if (!id || this.achievementForm.dirty) {
      const result = await this.persist();
      if (!result.success || !result.id) return;
      id = result.id;
    }

    this.dismissPopover.emit(true);
    this.popover.showPopover<EditImageProps>('Bild ändern', EditImageComponent, {
      target: { entityType: 'achievement', entityId: id, role: 'icon', kind: 'icon' },
      cropperSettings: ConfigService.imageSettings.achievement,
      imageUrl: this.props?.icon ?? undefined,
      imageId: this.props?.iconId,
    });
  }

  async save(): Promise<void> {
    if (this.saving() || this.achievementForm.invalid) return;
    if ((await this.persist()).success) this.dismissPopover.emit(true);
  }

  private async persist(): Promise<{ success: boolean; id?: string }> {
    const { unlocked, ...value } = this.achievementForm.getRawValue();
    this.saving.set(true);
    this.error.set(null);
    const result = await this.achievementService.store({
      ...value,
      unlocked: DateTime.fromISO(unlocked).toJSDate(),
      owner: this.props?.id ? this.props.owner : this.auth.user?.id,
    }, this.props?.id);
    this.saving.set(false);
    if (!result.success) this.error.set('Das Achievement wurde nicht gespeichert.');
    return result;
  }
}
