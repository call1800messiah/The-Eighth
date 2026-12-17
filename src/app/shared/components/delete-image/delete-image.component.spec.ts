import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { of } from 'rxjs';

import { DeleteImageComponent } from './delete-image.component';
import { ImageService } from '../../../core/services/image.service';
import { MentionService } from '../../../core/services/mention.service';
import { createComponentTestProviders } from '../../../testing/supabase-test-helpers';

describe('DeleteImageComponent', () => {
  let fixture: ComponentFixture<DeleteImageComponent>;
  let images: jasmine.SpyObj<ImageService>;
  let dismissed: boolean[];

  const image = { id: 'img1', thumbUrl: 'thumb', caption: 'Hafen' } as any;

  async function setup(usages: any[]) {
    images = jasmine.createSpyObj<ImageService>('ImageService', ['usages', 'delete']);
    images.usages.and.resolveTo(usages);
    images.delete.and.resolveTo();

    await TestBed.configureTestingModule({
      declarations: [DeleteImageComponent],
      providers: [
        ...createComponentTestProviders(),
        { provide: ImageService, useValue: images },
        {
          provide: MentionService,
          useValue: {
            getTargets: () => of([
              { entityType: 'person', entityId: 'katun', name: 'Katun' },
              { entityType: 'place', entityId: 'docks', name: 'Velkaran-Docks' },
            ]),
          },
        },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    fixture = TestBed.createComponent(DeleteImageComponent);
    fixture.componentInstance.props = { image };
    dismissed = [];
    fixture.componentInstance.dismissPopover.subscribe(value => dismissed.push(value));
    fixture.detectChanges();
    await settle();
  }

  /** Lets the pending promises finish, then renders. */
  async function settle() {
    await new Promise(resolve => setTimeout(resolve));
    fixture.detectChanges();
  }

  function deleteButton(): HTMLButtonElement {
    return [...fixture.nativeElement.querySelectorAll('button')]
      .find((b: HTMLButtonElement) => b.textContent.trim() === 'Löschen') as HTMLButtonElement;
  }

  it('deleting names where the image is used and asks first', async () => {
    await setup([
      { imageId: 'img1', entityType: 'person', entityId: 'katun', role: 'portrait' },
      { imageId: 'img1', entityType: 'place', entityId: 'docks', role: 'depicts' },
    ]);

    const text = fixture.nativeElement.textContent;
    expect(text).toContain('Porträt von Katun');
    expect(text).toContain('Markiert bei Velkaran-Docks');
    expect(images.delete).not.toHaveBeenCalled();

    deleteButton().click();
    await settle();

    expect(images.delete).toHaveBeenCalledWith('img1');
    expect(dismissed).toEqual([true]);
  });

  it('lists use as the map of a fight', async () => {
    await setup([{ entityType: 'combat_session', entityId: 's1', role: 'map' }]);

    expect(fixture.nativeElement.textContent).toContain('Karte eines Kampfes');
  });

  it('names a use whose entity the viewer cannot see by its kind', async () => {
    await setup([{ imageId: 'img1', entityType: 'achievement', entityId: 'a1', role: 'icon' }]);

    expect(fixture.nativeElement.textContent).toContain('Symbol eines Erfolgs');
  });

  it('says nothing uses an unused image', async () => {
    await setup([]);

    expect(fixture.nativeElement.textContent).toContain('Das Bild wird nirgends verwendet.');
  });

  it('shows the error and stays open when deleting fails', async () => {
    await setup([]);
    images.delete.and.rejectWith(new Error('denied'));

    spyOn(console, 'error');
    deleteButton().click();
    await settle();

    expect(fixture.nativeElement.textContent).toContain('Das Bild konnte nicht gelöscht werden.');
    expect(dismissed).toEqual([]);
  });
});
