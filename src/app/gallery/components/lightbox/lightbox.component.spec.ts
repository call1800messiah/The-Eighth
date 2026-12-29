import { ComponentFixture, TestBed } from '@angular/core/testing';
import { DatePipe } from '@angular/common';
import { NO_ERRORS_SCHEMA } from '@angular/core';

import { BodyLayerDirective } from '../../../shared/directives/body-layer.directive';
import { LightboxComponent } from './lightbox.component';
import type { TagTarget } from '../../../core/services/tag-target.service';
import { AuthService } from '../../../core/services/auth.service';
import { ImageService } from '../../../core/services/image.service';
import { PopoverService } from '../../../core/services/popover.service';
import { DeleteImageComponent } from '../../../shared/components/delete-image/delete-image.component';
import { EditImageMetaComponent } from '../edit-image-meta/edit-image-meta.component';
import { createComponentTestProviders } from '../../../testing/supabase-test-helpers';

describe('LightboxComponent', () => {
  let fixture: ComponentFixture<LightboxComponent>;
  let component: LightboxComponent;
  let images: jasmine.SpyObj<ImageService>;
  let popover: any;
  let user: any;
  let steps: number[];
  let closed: number;
  let nearEnd: number;

  const image = (id: string, links: any[] = [], owner = 'someone') => ({
    id, kind: 'scene', caption: '', altText: '', credit: '', date: null, links, owner, url: `u/${id}`, largeUrl: `l/${id}`,
  }) as any;

  const targets = new Map<string, TagTarget>([
    ['person:p1', { entityType: 'person', entityId: 'p1', name: 'Katun' }],
    ['note:n1', { entityType: 'note', entityId: 'n1', name: 'Gerücht' }],
  ]);

  function render(isGM: boolean, owner = 'someone') {
    // A fixture left alive would see the user change and trip NG0100
    fixture?.destroy();
    user.isGM = isGM;
    fixture = TestBed.createComponent(LightboxComponent);
    component = fixture.componentInstance;
    component.images = [
      image('a', [
        { imageId: 'a', entityType: 'person', entityId: 'p1', role: 'depicts' },
        { imageId: 'a', entityType: 'person', entityId: 'p1', role: 'portrait' },
        { imageId: 'a', entityType: 'note', entityId: 'n1', role: 'depicts' },
        { imageId: 'a', entityType: 'person', entityId: 'hidden', role: 'depicts' },
      ], owner),
      image('b'),
      image('c'),
    ];
    component.targets = targets;
    steps = [];
    closed = 0;
    nearEnd = 0;
    component.indexChange.subscribe(i => steps.push(i));
    component.closed.subscribe(() => closed++);
    component.nearEnd.subscribe(() => nearEnd++);
    fixture.detectChanges();
  }

  beforeEach(async () => {
    images = jasmine.createSpyObj<ImageService>('ImageService', ['tagImages', 'untagImages', 'clearDisplayImage', 'setDisplayImage', 'unlink']);
    images.unlink.and.resolveTo();
    images.tagImages.and.resolveTo();
    images.untagImages.and.resolveTo();
    images.clearDisplayImage.and.resolveTo();
    images.setDisplayImage.and.resolveTo();

    await TestBed.configureTestingModule({
      imports: [LightboxComponent],
      providers: [
        ...createComponentTestProviders(),
        { provide: ImageService, useValue: images },
      ],
    }).overrideComponent(LightboxComponent, { set: { imports: [DatePipe], schemas: [NO_ERRORS_SCHEMA] } }).compileComponents();
    popover = TestBed.inject(PopoverService);
    user = (TestBed.inject(AuthService) as any).user;
  });

  function key(key: string, target?: HTMLElement) {
    (target ?? document).dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  }

  it('steps with the arrow keys within the images and closes on Escape', () => {
    render(false);
    key('ArrowLeft');
    key('ArrowRight');
    key('Escape');
    expect(steps).toEqual([1]);
    expect(closed).toBe(1);
  });

  it('ignores keys typed into a field, and while a dialog is open', () => {
    render(false);
    const input = document.createElement('input');
    document.body.appendChild(input);
    key('ArrowRight', input);
    input.remove();
    popover.isPopoverVisible$.next(true);
    key('Escape');
    expect(steps).toEqual([]);
    expect(closed).toBe(0);
  });

  it('ignores keys in the open list of a select', () => {
    render(false);
    const select = document.createElement('select');
    const option = select.appendChild(document.createElement('option'));
    document.body.appendChild(select);
    key('ArrowRight', option);
    key('Escape', option);
    select.remove();
    expect(steps).toEqual([]);
    expect(closed).toBe(0);
  });

  it('shows one row per entity with all its roles, and leaves out entities it cannot name', () => {
    render(false);
    const rows = component.rows(component.images[0]);
    expect(rows.map(r => [r.target.name, r.roles])).toEqual([['Katun', ['depicts', 'portrait']], ['Gerücht', ['depicts']]]);
    expect(fixture.nativeElement.querySelector('.marks').textContent).toContain('Porträt');
  });

  it('offers editing to GMs and the owner only', () => {
    render(false);
    expect(component.canEdit).toBeFalse();
    expect(fixture.nativeElement.querySelector('app-tag-picker')).toBeNull();
    expect(fixture.nativeElement.querySelector('.delete')).toBeNull();

    render(false, 'user-1');
    expect(component.canEdit).toBeTrue();
    render(true);
    expect(fixture.nativeElement.querySelector('app-tag-picker')).toBeTruthy();
  });

  it('offers only the display roles the entity has and the image does not hold yet', () => {
    render(true);
    const [katun, note] = component.rows(component.images[0]);
    expect(component.rolesToSet(katun)).toEqual(['banner']);
    expect(component.rolesToSet(note)).toEqual([]);
  });

  it('adds a tag, sets a role, and removes an entity in every role', async () => {
    render(true);
    await component.addTag({ entityType: 'place', entityId: 'pl1', name: 'Docks' });
    expect(images.tagImages).toHaveBeenCalledWith(['a'], [{ entityType: 'place', entityId: 'pl1' }]);

    const [katun] = component.rows(component.images[0]);
    await component.setRole(katun, 'banner');
    expect(images.setDisplayImage).toHaveBeenCalledWith('person', 'p1', 'banner', 'a');

    await component.removeRow(katun);
    expect(images.untagImages).toHaveBeenCalledWith(['a'], 'person', 'p1');
    expect(images.clearDisplayImage).toHaveBeenCalledWith('person', 'p1', 'portrait');
  });

  describe('what a player who owns the image may do', () => {
    beforeEach(() => render(false, 'user-1'));

    it('gets no role choice: display roles belong to the entity, which the database checks', () => {
      expect(fixture.nativeElement.querySelector('.role')).toBeNull();
    });

    it('removes only the tag, never a display role', async () => {
      const [katun] = component.rows(component.images[0]);
      await component.removeRow(katun);
      expect(images.untagImages).toHaveBeenCalledWith(['a'], 'person', 'p1');
      expect(images.clearDisplayImage).not.toHaveBeenCalled();
    });

    it('gets no remove button on a row without a tag', () => {
      component.images = [image('a', [{ imageId: 'a', entityType: 'person', entityId: 'p1', role: 'portrait' }], 'user-1')];
      fixture.componentRef.changeDetectorRef.markForCheck();
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('.marks li button')).toBeNull();
    });
  });

  it('a GM removes a map link too', async () => {
    render(true);
    component.images = [image('a', [{ imageId: 'a', entityType: 'place', entityId: 'pl1', role: 'map' }])];
    component.targets = new Map([['place:pl1', { entityType: 'place', entityId: 'pl1', name: 'Docks' } as TagTarget]]);
    await component.removeRow(component.rows(component.images[0])[0]);
    expect(images.unlink).toHaveBeenCalledWith('a', 'place', 'pl1', 'map');
  });

  it('shows why a change failed', async () => {
    render(true);
    images.setDisplayImage.and.rejectWith(new Error('Ein verborgenes Bild ist hier bereits gesetzt.'));
    await component.setRole(component.rows(component.images[0])[0], 'banner');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.te-error').textContent).toContain('Ein verborgenes Bild');
  });

  it('opens editing and deleting for the image', () => {
    render(true);
    component.edit();
    component.remove();
    const shown = popover.showPopover.calls.allArgs().map((args: any[]) => args[1]);
    expect(shown).toEqual([EditImageMetaComponent, DeleteImageComponent]);
  });

  it('shares the image itself, through one stable item', () => {
    render(true);
    expect(component.item).toEqual({ access: [], collection: 'images', id: 'a', owner: 'someone' });
    expect(component.item).toBe(component.item);
    component.index = 1;
    expect(component.item.id).toBe('b');
  });

  it('says where it is, and that more images follow', () => {
    render(false);
    const count = () => fixture.nativeElement.querySelector('.count').textContent.replace(/\s+/g, ' ');
    expect(count()).toContain('1 von 3 ');
    component.more = true;
    fixture.componentRef.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    expect(count()).toContain('1 von 3+');
  });

  describe('swiping', () => {
    const touch = (x: number, y: number) => ({ clientX: x, clientY: y });
    const swipe = (from: any, to: any, second?: any) => {
      component.touchStart({ touches: second ? [from, second] : [from] } as any);
      component.touchEnd({ touches: [], changedTouches: [to] } as any);
    };

    beforeEach(() => {
      render(false);
      component.index = 1;
    });

    it('turns to the next image on a swipe left and back on a swipe right', () => {
      swipe(touch(200, 100), touch(100, 110));
      swipe(touch(100, 100), touch(200, 110));
      expect(steps).toEqual([2, 0]);
    });

    it('ignores short and vertical moves and pinching', () => {
      swipe(touch(200, 100), touch(170, 100));
      swipe(touch(200, 100), touch(120, 300));
      swipe(touch(200, 100), touch(100, 100), touch(50, 50));
      expect(steps).toEqual([]);
    });
  });

  it('asks for more images on the last one', () => {
    render(false);
    component.index = 2;
    component.ngOnChanges();
    expect(nearEnd).toBe(1);
  });

  it('marks its Escape as handled, so the panel behind it stays open', () => {
    render(false);
    const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    document.dispatchEvent(event);
    expect(event.defaultPrevented).toBeTrue();
  });

  it('covers the whole app, shell included (rendered at the body)', () => {
    render(false);
    // The move itself is BodyLayerDirective's spec; here: it is attached.
    expect(fixture.debugElement.injector.get(BodyLayerDirective, null)).not.toBeNull();
  });
});
