import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';

import type { TaggedImage } from '../../../core/models/image';
import { ScenesComponent } from './scenes.component';
import { DeleteImageComponent } from '../../../shared/components/delete-image/delete-image.component';
import { AuthService } from '../../../core/services/auth.service';
import { PopoverService } from '../../../core/services/popover.service';
import { EditSceneComponent } from '../edit-scene/edit-scene.component';
import { EditAccessComponent } from '../../../shared/components/edit-access/edit-access.component';
import { createComponentTestProviders } from '../../../testing/supabase-test-helpers';

describe('ScenesComponent', () => {
  let component: ScenesComponent;
  let fixture: ComponentFixture<ScenesComponent>;
  let auth: any;
  let popover: any;

  const base = { storagePath: 'images/x/scene.png', width: 10, height: 10, kind: 'scene' as const };
  const own: TaggedImage = { ...base, id: 's1', url: 'https://example.com/1.jpg', thumbUrl: 'https://example.com/1-thumb.jpg', caption: 'Eigene', owner: 'user-1', people: ['p1'] };
  const shared: TaggedImage = { ...base, id: 's2', url: 'https://example.com/2.jpg', thumbUrl: 'https://example.com/2-thumb.jpg', caption: '', owner: 'user-2', people: ['p1'] };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [ScenesComponent],
      providers: [
        ...createComponentTestProviders(),
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    auth = TestBed.inject(AuthService);
    popover = TestBed.inject(PopoverService);
    fixture = TestBed.createComponent(ScenesComponent);
    component = fixture.componentInstance;
    component.scenes = [own, shared];
    fixture.detectChanges();
  });

  it('renders one linked thumbnail per scene', () => {
    const links = fixture.nativeElement.querySelectorAll('.scene a');
    expect(links.length).toBe(2);
    expect(links[0].getAttribute('href')).toBe(own.url);
    expect(fixture.nativeElement.textContent).toContain('Eigene');
  });

  it('shows actions only on scenes the user owns', () => {
    const scenes = fixture.nativeElement.querySelectorAll('.scene');
    expect(scenes[0].querySelector('.actions')).not.toBeNull();
    expect(scenes[1].querySelector('.actions')).toBeNull();
  });

  it('shows actions on every scene for a GM', () => {
    auth.user.isGM = true;
    // Zoneless TestBed: state changed outside an event needs the view marked dirty
    fixture.componentRef.changeDetectorRef.markForCheck();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelectorAll('.scene .actions').length).toBe(2);
  });

  it('opens the edit popover with the scene', () => {
    component.edit(own);

    expect(popover.showPopover).toHaveBeenCalledWith('Szene bearbeiten', EditSceneComponent, { image: own });
  });

  it('opens access management for the scene', () => {
    component.editAccess(own);

    expect(popover.showPopover).toHaveBeenCalledWith('Zugriff regeln', EditAccessComponent, {
      collection: 'images',
      documentId: 's1',
      ownerId: 'user-1',
    });
  });

  it('asks before deleting, naming where the image is used', () => {
    component.remove(own);

    expect(popover.showPopover).toHaveBeenCalledWith('Szene löschen', DeleteImageComponent, { image: own });
  });
});
