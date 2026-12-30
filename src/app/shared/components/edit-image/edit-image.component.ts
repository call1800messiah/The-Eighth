import { ChangeDetectorRef, Component, EventEmitter, Input, OnInit, Output, ViewChild, ChangeDetectionStrategy, inject } from '@angular/core';
import { CropperSettings, ImageCropperComponent } from 'ngx-img-cropper';

import type { PopoverChild } from '../../models/popover-child';
import type { EditImageProps } from '../../models/edit-image-props';
import type { EditAccessProps } from '../../models/edit-access-props';
import { AuthService } from '../../../core/services/auth.service';
import { PopoverService } from '../../../core/services/popover.service';
import { EditAccessComponent } from '../edit-access/edit-access.component';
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
  private auth = inject(AuthService);
  private cdr = inject(ChangeDetectorRef);
  private images = inject(ImageService);
  private popover = inject(PopoverService);
  private util = inject(UtilService);

  @Input() props: EditImageProps;
  @Output() dismissPopover = new EventEmitter<boolean>();
  @ViewChild('cropper') cropper: ImageCropperComponent;
  croppedImageData: any = {};
  cropperSettings: CropperSettings;
  /** "Bild entfernen" was clicked once. */
  confirmRemove = false;
  /** A stored image with the same content as the one being saved. */
  duplicate: ImageRecord | null = null;
  error: string | null = null;
  busy = false;
  private pendingFile: File | null = null;
  imageName: string;
  /** Owner of the current display image, once loaded; null for an image without one. */
  private imageOwner: string | null = null;
  private ownerLoaded = false;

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
    this.loadOwner();
  }


  /**
   * Opens the access dialog for the current display image itself, so it can be
   * shared or unshared apart from its entity.
   */
  editAccess(): void {
    this.dismissPopover.emit(true);
    this.popover.showPopover<EditAccessProps>('Zugriff regeln', EditAccessComponent, {
      collection: 'images',
      documentId: this.props.imageId,
      ownerId: this.imageOwner ?? undefined,
    });
  }


  private async loadOwner(): Promise<void> {
    if (!this.props.imageId) {
      return;
    }
    try {
      this.imageOwner = await this.images.ownerOf(this.props.imageId);
    } catch {
      return;
    }
    this.ownerLoaded = true;
    this.cdr.markForCheck();
  }


  /**
   * The viewer may share the current image: a GM any image, also one without
   * an owner, a player their own. Read on every check, since isGM can arrive
   * after the editor opened. Not while a new image is picked: the dialog
   * would apply to the old one and close the editor with the crop.
   */
  get canShare(): boolean {
    const user = this.auth.user;
    if (!this.ownerLoaded || !user || this.imageName) {
      return false;
    }
    return user.isGM || (!!this.imageOwner && user.id === this.imageOwner);
  }


  /** Removes the display image from the entity on the second click; the image itself stays. */
  async delete(): Promise<void> {
    if (!this.confirmRemove) {
      this.confirmRemove = true;
      return;
    }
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
    this.confirmRemove = false;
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
}
