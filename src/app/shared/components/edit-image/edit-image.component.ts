import { Component, EventEmitter, Input, OnInit, Output, ViewChild, ChangeDetectionStrategy, inject } from '@angular/core';
import { CropperSettings, ImageCropperComponent } from 'ngx-img-cropper';

import type { PopoverChild } from '../../models/popover-child';
import type { EditImageProps } from '../../models/edit-image-props';
import { UtilService } from '../../../core/services/util.service';
import type { ImageRecord } from '../../../core/models/image';
import { ImageService } from '../../../core/services/image.service';



@Component({
  selector: 'app-edit-image',
  templateUrl: './edit-image.component.html',
  styleUrls: ['./edit-image.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false
})
export class EditImageComponent implements OnInit, PopoverChild {
  private images = inject(ImageService);
  private util = inject(UtilService);

  @Input() props: EditImageProps;
  @Output() dismissPopover = new EventEmitter<boolean>();
  @ViewChild('cropper') cropper: ImageCropperComponent;
  croppedImageData: any = {};
  cropperSettings: CropperSettings;
  deleteDisabled = true;
  /** A stored image with the same content as the one being saved. */
  duplicate: ImageRecord | null = null;
  error: string | null = null;
  busy = false;
  private pendingFile: File | null = null;
  imageName: string;

  constructor() {
    this.cropperSettings = new CropperSettings();
    this.cropperSettings.dynamicSizing = true;
    this.cropperSettings.noFileInput = true;
  }

  ngOnInit(): void {
    if (this.props.cropperSettings) {
      Object.entries(this.props.cropperSettings).forEach(([key, value]) => {
        this.cropperSettings[key] = value;
      });
    }
  }


  /** Removes the display image from the entity; the image itself stays. */
  async delete(): Promise<void> {
    const { entityType, entityId, role } = this.props.target;
    await this.run(() => this.images.clearDisplayImage(entityType, entityId, role));
  }


  /**
   * Uploads the cropped image and sets it as the display image, unless the
   * same file is already stored: then the existing image is offered first.
   */
  async saveImage(): Promise<void> {
    const blob = this.util.dataURLtoBlob(this.croppedImageData.image);
    const file = new File([blob], this.props.target.kind, { type: blob.type });
    this.error = null;
    let duplicate: ImageRecord | null;
    try {
      duplicate = await this.images.findDuplicate(file);
    } catch (error) {
      this.error = EditImageComponent.message(error);
      return;
    }
    if (duplicate) {
      this.duplicate = duplicate;
      this.pendingFile = file;
      return;
    }
    await this.uploadAndSet(file);
  }


  /** Sets the stored duplicate as the display image instead of uploading again. */
  async useExisting(): Promise<void> {
    const { entityType, entityId, role } = this.props.target;
    const imageId = this.duplicate.id;
    await this.run(() => this.images.setDisplayImage(entityType, entityId, role, imageId));
  }


  /** Uploads the file although the same one is already stored. */
  async uploadAnyway(): Promise<void> {
    await this.uploadAndSet(this.pendingFile);
  }


  private async uploadAndSet(file: File): Promise<void> {
    const { entityType, entityId, role, kind } = this.props.target;
    await this.run(async () => {
      const image = await this.images.upload(file, kind);
      await this.images.setDisplayImage(entityType, entityId, role, image.id);
    });
  }


  /** Runs a write, closes the popover on success, shows the error otherwise. */
  private async run(write: () => Promise<void>): Promise<void> {
    this.error = null;
    this.busy = true;
    try {
      await write();
      this.dismissPopover.emit(true);
    } catch (error) {
      this.error = EditImageComponent.message(error);
    } finally {
      this.busy = false;
    }
  }


  private static message(error: unknown): string {
    return error instanceof Error && error.message ? error.message : 'Das Bild konnte nicht gespeichert werden.';
  }


  selectedImageChanged(event) {
    const image: any = new Image();
    const file: File = event.target.files[0];
    if (!file) {
      return;
    }
    this.imageName = file.name;
    // A duplicate found for the previous pick no longer applies
    this.duplicate = null;
    this.pendingFile = null;
    const myReader: FileReader = new FileReader();
    const that = this;
    myReader.onloadend = (loadEvent: any) => {
      image.src = loadEvent.target.result;
      that.cropper.setImage(image);
    };

    myReader.readAsDataURL(file);
  }

  toggleDelete() {
    this.deleteDisabled = !this.deleteDisabled;
  }
}
