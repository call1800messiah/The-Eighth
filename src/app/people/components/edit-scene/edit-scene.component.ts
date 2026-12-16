import { Component, EventEmitter, Input, OnInit, Output, ChangeDetectionStrategy, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';

import type { PopoverChild } from '../../../shared/models/popover-child';
import type { EditSceneProps, Person } from '../../models';
import type { TaggedImage } from '../../../core/models/image';
import { PeopleService } from '../../services/people.service';
import { ImageService } from '../../../core/services/image.service';
import { UtilService } from '../../../core/services/util.service';



@Component({
  selector: 'app-edit-scene',
  templateUrl: './edit-scene.component.html',
  styleUrls: ['./edit-scene.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false
})
export class EditSceneComponent implements OnInit, PopoverChild {
  private peopleService = inject(PeopleService);
  private images = inject(ImageService);

  /**
   * Raster formats only: unlike the cropper, scenes store the uploaded bytes
   * as they are, and an SVG opened from storage would run its scripts on the
   * app's own origin.
   */
  static readonly imageTypes = ['image/png', 'image/jpeg', 'image/gif', 'image/webp'];

  @Input() props: EditSceneProps;
  accept = EditSceneComponent.imageTypes.join(',');
  @Output() dismissPopover = new EventEmitter<boolean>();
  caption = '';
  file: File | null = null;
  fileInvalid = false;
  people$: Observable<Person[]>;
  saving = false;
  /** May hold ids of people the user cannot see; those are kept as they are */
  selected = new Set<string>();

  ngOnInit(): void {
    this.people$ = this.peopleService.getPeople().pipe(
      map(people => [...people].sort(UtilService.orderByName)),
    );

    if (this.props.image) {
      this.caption = this.props.image.caption;
      this.props.image.people.forEach(id => this.selected.add(id));
    } else if (this.props.personId) {
      this.selected.add(this.props.personId);
    }
  }



  get canSave(): boolean {
    return !this.saving
      && this.selected.size > 0
      && (!!this.props.image || !!this.file);
  }


  fileChanged(event: Event) {
    const file = (event.target as HTMLInputElement).files?.[0] ?? null;
    this.fileInvalid = !!file && !EditSceneComponent.imageTypes.includes(file.type);
    this.file = file && !this.fileInvalid ? file : null;
  }


  toggle(personId: string, checked: boolean) {
    if (checked) {
      this.selected.add(personId);
    } else {
      this.selected.delete(personId);
    }
  }


  async save() {
    if (!this.canSave) {
      return;
    }

    this.saving = true;
    try {
      if (this.props.image) {
        await this.update(this.props.image);
      } else {
        await this.create();
      }
      this.dismissPopover.emit(true);
    } catch (error) {
      console.error('Saving scene failed', error);
      this.saving = false;
    }
  }


  /** Uploads the scene and tags its people; an untagged scene would be lost, so it goes again. */
  private async create(): Promise<void> {
    const caption = this.caption.trim();
    const image = await this.images.upload(this.file, 'scene', { caption });
    try {
      for (const personId of this.selected) {
        await this.images.link(image.id, 'person', personId, 'depicts');
      }
    } catch (error) {
      await this.images.delete(image.id)
        .catch(removeError => console.error('Removing scene image failed', removeError));
      throw error;
    }
  }


  /**
   * Writes only the tags that changed, so a tag on a person the editor cannot
   * see is never touched.
   */
  private async update(image: TaggedImage): Promise<void> {
    await this.images.updateMeta(image.id, { caption: this.caption.trim() });
    for (const personId of image.people.filter(id => !this.selected.has(id))) {
      await this.images.unlink(image.id, 'person', personId, 'depicts');
    }
    for (const personId of [...this.selected].filter(id => !image.people.includes(id))) {
      await this.images.link(image.id, 'person', personId, 'depicts');
    }
  }
}
