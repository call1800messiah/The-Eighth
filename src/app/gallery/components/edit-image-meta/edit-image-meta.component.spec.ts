import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';

import { EditImageMetaComponent } from './edit-image-meta.component';
import { ImageService } from '../../../core/services/image.service';

describe('EditImageMetaComponent', () => {
  let fixture: ComponentFixture<EditImageMetaComponent>;
  let component: EditImageMetaComponent;
  let images: jasmine.SpyObj<ImageService>;
  let dismissed: boolean[];

  beforeEach(async () => {
    images = jasmine.createSpyObj<ImageService>('ImageService', ['updateMeta']);
    images.updateMeta.and.resolveTo();
    await TestBed.configureTestingModule({
      declarations: [EditImageMetaComponent],
      providers: [{ provide: ImageService, useValue: images }],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    fixture = TestBed.createComponent(EditImageMetaComponent);
    component = fixture.componentInstance;
    component.props = {
      image: { id: 'i1', caption: 'Am Hafen', altText: '', credit: 'Selbst', date: { day: 5, precision: 'year' } } as any,
    };
    dismissed = [];
    component.dismissPopover.subscribe(v => dismissed.push(v));
    fixture.detectChanges();
  });

  it('starts from the image', () => {
    expect(component.form.value).toEqual({ caption: 'Am Hafen', altText: '', credit: 'Selbst', date: { day: 5, precision: 'year' } });
  });

  it('saves trimmed texts and the date, then closes', async () => {
    component.form.patchValue({ altText: '  Hafen bei Nacht ', credit: ' ', date: null });
    await component.save();
    expect(images.updateMeta).toHaveBeenCalledWith('i1', { caption: 'Am Hafen', altText: 'Hafen bei Nacht', credit: '', date: null });
    expect(dismissed).toEqual([true]);
  });

  it('stays open with an error when saving fails', async () => {
    images.updateMeta.and.rejectWith(new Error('nope'));
    await component.save();
    expect(component.error).toBe('Das Bild konnte nicht gespeichert werden.');
    expect(dismissed).toEqual([]);
  });
});
