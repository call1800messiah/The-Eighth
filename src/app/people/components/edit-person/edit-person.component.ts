import { Component, EventEmitter, Input, OnDestroy, OnInit, Output, ChangeDetectionStrategy, inject } from '@angular/core';
import { UntypedFormControl, UntypedFormGroup } from '@angular/forms';
import { Subscription } from 'rxjs';

import type { Person } from '../../models/person';
import type { Place } from '../../../places/models/place';
import type { PopoverChild } from '../../../shared/models/popover-child';
import { AuthService } from '../../../core/services/auth.service';
import { PeopleService } from '../../services/people.service';
import { PlaceService } from '../../../places/services/place.service';



@Component({
  selector: 'app-edit-person',
  templateUrl: './edit-person.component.html',
  styleUrls: ['./edit-person.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false
})
export class EditPersonComponent implements OnInit, OnDestroy, PopoverChild {
  private auth = inject(AuthService);
  private peopleService = inject(PeopleService);
  private placeService = inject(PlaceService);

  @Input() props: Partial<Person> = {};
  tags: string[] = [];
  tagWarning = '';
  private savedId?: string;
  saving = false;
  error = '';

  @Output() dismissPopover = new EventEmitter<boolean>();
  personForm = new UntypedFormGroup({
    birth: new UntypedFormControl(null),
    culture: new UntypedFormControl(''),
    death: new UntypedFormControl(null),
    height: new UntypedFormControl(0),
    location: new UntypedFormControl(''),
    name: new UntypedFormControl(''),
    pc: new UntypedFormControl(false),
    profession: new UntypedFormControl(''),
    race: new UntypedFormControl(''),
    title: new UntypedFormControl(''),
    xp: new UntypedFormControl(0),
    xpSpent: new UntypedFormControl(null),
  });
  /** Old date texts the user discarded; cleared on save. */
  discardedLegacy = { birth: false, death: false };
  userID: string;
  places: Place[] = [];
  placeTypes = PlaceService.placeTypes;
  private subscription = new Subscription();

  constructor() {
    this.subscription.add(
      this.auth.user$.subscribe((user) => {
        this.userID = user.id;
      })
    );
    this.subscription.add(
      this.placeService.getPlaces().subscribe((places) => {
        this.places = places;
      })
    );
  }

  ngOnInit(): void {
    if (this.props.id) {
      const person = this.props as Person;
      this.tags = [...(person.tags ?? [])];
      this.personForm.patchValue(person);
      if (person.location && person.location.id) {
        this.personForm.patchValue({ location: person.location.id });
      } else if (person.location) {
        this.personForm.patchValue({ location: person.location.name });
      }
    }
  }

  ngOnDestroy() {
    this.subscription.unsubscribe();
  }


  addTag(input: HTMLInputElement): void {
    const tag = input.value.trim();
    const similar = this.tags.find(existing => existing.localeCompare(tag, 'de', { sensitivity: 'base' }) === 0);
    if (similar) {
      this.tagWarning = 'Schon vorhanden: ' + similar;
      return;
    }
    if (tag) this.tags = [...this.tags, tag];
    input.value = '';
    this.tagWarning = '';
  }

  async save(tagInput?: HTMLInputElement) {
    if (tagInput?.value.trim()) this.addTag(tagInput);
    if (this.personForm.invalid) {
      this.personForm.markAllAsTouched();
      return;
    }
    const person: Person = {
      ...this.personForm.value
    };
    if (this.discardedLegacy.birth) {
      person.birthLegacy = null;
    }
    if (this.discardedLegacy.death) {
      person.deathLegacy = null;
    }
    if (this.props.id) {
      person.owner = this.props.owner;
    } else {
      person.owner = this.userID;
    }
    if (this.saving) return;
    this.saving = true;
    const result = await this.peopleService.store(person, this.props.id ?? this.savedId);
    if (!result?.success) {
      this.saving = false;
      this.error = 'Speichern ist fehlgeschlagen.';
      return;
    }
    this.savedId = result.id ?? this.props.id;
    const previous = this.props.tags ?? [];
    if ((previous.length || this.tags.length) && !await this.peopleService.storeTags(this.savedId, previous, this.tags)) {
      this.saving = false;
      this.error = 'Stammdaten gespeichert. Merkmale konnten nicht gespeichert werden.';
      return;
    }
    this.saving = false;
    this.dismissPopover.emit(true);
  }
}
