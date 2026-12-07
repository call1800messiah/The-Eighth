import { Component, EventEmitter, Input, OnDestroy, OnInit, Output, ChangeDetectionStrategy, inject } from '@angular/core';
import { UntypedFormControl, UntypedFormGroup, Validators } from '@angular/forms';
import { Observable, Subscription } from 'rxjs';
import { map } from 'rxjs/operators';
import { DateTime } from 'luxon';

import type { Achievement } from '../../models/achievement';
import type { Person } from '../../../people/models/person';
import type { PopoverChild } from '../../../shared/models/popover-child';
import type { EditImageProps } from '../../../shared/models/edit-image-props';
import { AuthService } from '../../../core/services/auth.service';
import { ConfigService } from '../../../core/services/config.service';
import { PopoverService } from '../../../core/services/popover.service';
import { UtilService } from '../../../core/services/util.service';
import { AchievementService } from '../../services/achievement.service';
import { PeopleService } from '../../../people/services/people.service';
import { EditImageComponent } from '../../../shared/components/edit-image/edit-image.component';



@Component({
  selector: 'app-edit-achievement',
  templateUrl: './edit-achievement.component.html',
  styleUrls: ['./edit-achievement.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false
})
export class EditAchievementComponent implements OnInit, OnDestroy, PopoverChild {
  private achievementService = inject(AchievementService);
  private auth = inject(AuthService);
  private peopleService = inject(PeopleService);
  private popover = inject(PopoverService);
  private util = inject(UtilService);

  @Input() props: Achievement;
  @Output() dismissPopover = new EventEmitter<boolean>();
  achievementForm = new UntypedFormGroup({
    description: new UntypedFormControl(''),
    name: new UntypedFormControl('', Validators.required),
    people: new UntypedFormControl([]),
    // An ISO date like the <input type="date"> writes; save() parses it with fromISO.
    unlocked: new UntypedFormControl(DateTime.now().toISODate(), Validators.required),
  });
  /** True while a save runs, so a second click can't insert the achievement twice. */
  saving = false;
  userID: string;
  playerCharacter$: Observable<Person[]>;
  private subscription = new Subscription();

  constructor() {
    this.playerCharacter$ = this.peopleService.getPeople().pipe(
      map((people) => people.filter((person) => person.pc))
    );
    this.subscription.add(
      this.auth.user$.subscribe((user) => {
        this.userID = user.id;
      })
    );
  }

  ngOnInit(): void {
    if (this.props.id) {
      const {
        description,
        name,
        people,
        unlocked,
      } = this.props;
      this.achievementForm.patchValue({
        description,
        name,
        people,
        unlocked: DateTime.fromJSDate(unlocked).toISODate(),
      });
    }
  }

  ngOnDestroy(): void {
    this.subscription.unsubscribe();
  }



  comparePCs(pc1: Person, pc2: Person) {
    return pc1 && pc2 ? pc1.name === pc2.name : pc1 === pc2;
  }


  /**
   * Switches the popover to the image cropper. A new achievement is saved
   * first, since the upload path and `updateRef` need its id; unsaved edits
   * to an existing one are saved too, so they aren't lost with the dialog.
   */
  async editImage() {
    if (this.saving) {
      return;
    }
    let id = this.props.id;
    if (!id || this.achievementForm.dirty) {
      const result = await this.persist();
      if (!result?.success || !result.id) {
        return;
      }
      id = result.id;
    }

    const name = this.achievementForm.value.name || this.props.name || id;
    this.dismissPopover.emit(true);
    this.popover.showPopover<EditImageProps>('Bild ändern', EditImageComponent, {
      bucket: AchievementService.collection,
      cropperSettings: ConfigService.imageSettings.achievement,
      imageName: this.util.slugify(name),
      imageUrl: this.props.icon ?? undefined,
      updateRef: {
        attribute: 'icon',
        collection: AchievementService.collection,
        id,
      },
    });
  }


  save() {
    if (this.saving) {
      return;
    }
    this.persist().then(() => {
      this.dismissPopover.emit(true);
    });
  }


  private async persist(): Promise<{ success: boolean; id?: string }> {
    this.saving = true;
    try {
      return await this.store();
    } finally {
      this.saving = false;
    }
  }


  private store(): Promise<{ success: boolean; id?: string }> {
    const achievement: Partial<Achievement> = {
      ...this.achievementForm.value,
      people: this.achievementForm.value.people.map((person) => person.id),
      unlocked: DateTime.fromISO(this.achievementForm.value.unlocked).toJSDate(),
    };
    if (this.props.id) {
      achievement.owner = this.props.owner;
    } else {
      achievement.owner = this.userID;
    }
    return this.achievementService.store(achievement, this.props.id);
  }
}
