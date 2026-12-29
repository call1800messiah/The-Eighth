import { Component, EventEmitter, Input, OnInit, Output, ChangeDetectionStrategy, inject } from '@angular/core';
import { UntypedFormControl, UntypedFormGroup } from '@angular/forms';

import type { PopoverChild } from '../../../shared/models/popover-child';
import type { GalleryImage } from '../../../core/models/gallery-image';
import { ImageService } from '../../../core/services/image.service';

export interface EditImageMetaProps {
  image: GalleryImage;
}

/** Caption, alt text, credit and in-game date of an image. */
@Component({
  selector: 'app-edit-image-meta',
  templateUrl: './edit-image-meta.component.html',
  styles: 'form { display: flex; flex-direction: column; gap: var(--space-4); }',
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class EditImageMetaComponent implements OnInit, PopoverChild {
  private images = inject(ImageService);

  @Input() props: EditImageMetaProps;
  @Output() dismissPopover = new EventEmitter<boolean>();

  form = new UntypedFormGroup({
    caption: new UntypedFormControl(''),
    altText: new UntypedFormControl(''),
    credit: new UntypedFormControl(''),
    date: new UntypedFormControl(null),
  });
  busy = false;
  error: string | null = null;


  ngOnInit(): void {
    const { caption, altText, credit, date } = this.props.image;
    this.form.setValue({ caption, altText, credit, date });
  }


  async save(): Promise<void> {
    this.form.markAllAsTouched();
    if (this.form.invalid || this.busy) {
      return;
    }
    this.busy = true;
    this.error = null;
    try {
      const { caption, altText, credit, date } = this.form.value;
      await this.images.updateMeta(this.props.image.id, {
        caption: caption ?? '',
        altText: (altText ?? '').trim(),
        credit: (credit ?? '').trim(),
        date: date ?? null,
      });
      this.dismissPopover.emit(true);
    } catch {
      this.error = 'Das Bild konnte nicht gespeichert werden.';
    } finally {
      this.busy = false;
    }
  }
}
