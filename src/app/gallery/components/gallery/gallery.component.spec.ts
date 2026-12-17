import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { BehaviorSubject, of, Subject } from 'rxjs';

import { GalleryComponent } from './gallery.component';
import { GALLERY_PAGE, GalleryService } from '../../services/gallery.service';
import { TagTargetService } from '../../../core/services/tag-target.service';
import { createComponentTestProviders } from '../../../testing/supabase-test-helpers';

describe('GalleryComponent', () => {
  let fixture: ComponentFixture<GalleryComponent>;
  let component: GalleryComponent;
  let gallery: jasmine.SpyObj<GalleryService>;
  let params: BehaviorSubject<any>;
  let changes: Subject<void>;
  let router: jasmine.SpyObj<Router>;

  const image = (id: string) => ({ id, width: 300, height: 150, kind: 'scene', caption: '', altText: '', links: [], shared: true }) as any;
  const page = (from: number, n: number) => Array.from({ length: n }, (_, i) => image(`i${from + i}`));

  async function settle() {
    await new Promise(resolve => setTimeout(resolve));
    fixture.detectChanges();
  }

  beforeEach(async () => {
    gallery = jasmine.createSpyObj<GalleryService>('GalleryService', ['search', 'changes']);
    changes = new Subject<void>();
    gallery.changes.and.returnValue(changes);
    gallery.search.and.callFake(async (_f, offset, limit = GALLERY_PAGE) => page(offset, Math.min(limit, 70 - offset)));
    params = new BehaviorSubject(convertToParamMap({ kind: 'scene', tag: 'person:11111111-2222-4333-8444-555555555555' }));
    router = jasmine.createSpyObj<Router>('Router', ['navigate']);

    await TestBed.configureTestingModule({
      declarations: [GalleryComponent],
      providers: [
        ...createComponentTestProviders(),
        { provide: GalleryService, useValue: gallery },
        { provide: TagTargetService, useValue: { getTargetMap: () => of(new Map()) } },
        { provide: ActivatedRoute, useValue: { queryParamMap: params } },
        { provide: Router, useValue: router },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    fixture = TestBed.createComponent(GalleryComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await settle();
  });

  it('searches with the filter from the URL and shows the first page', () => {
    const [filter, offset, limit] = gallery.search.calls.mostRecent().args;
    expect(filter.kinds).toEqual(['scene']);
    expect(filter.tags).toEqual([{ type: 'person', id: '11111111-2222-4333-8444-555555555555' }]);
    expect([offset, limit]).toEqual([0, GALLERY_PAGE]);
    expect(fixture.nativeElement.querySelectorAll('.tile').length).toBe(GALLERY_PAGE);
  });

  it('loads the next page and stops at the end', async () => {
    await component.loadMore();
    expect(gallery.search.calls.mostRecent().args[1]).toBe(GALLERY_PAGE);
    expect(component.images.length).toBe(70);
    expect(component.exhausted).toBeTrue();

    gallery.search.calls.reset();
    await component.loadMore();
    expect(gallery.search).not.toHaveBeenCalled();
  });

  it('a filter change goes into the URL', () => {
    component.setFilter({ ...component.filter, kinds: ['portrait'], untagged: true });
    expect(router.navigate).toHaveBeenCalledWith([], jasmine.objectContaining({
      queryParams: { kind: 'portrait', tag: 'person:11111111-2222-4333-8444-555555555555', untagged: '1' },
      replaceUrl: true,
    }));
  });

  it('a new filter from the URL starts over and drops the answer to the old one', async () => {
    let answerOld!: (images: any[]) => void;
    gallery.search.and.returnValue(new Promise(resolve => answerOld = resolve));
    const stale = component.loadMore();
    gallery.search.and.resolveTo([image('new')]);
    params.next(convertToParamMap({ kind: 'portrait' }));
    await settle();
    answerOld(page(100, 60));
    await stale;

    expect(component.images.map(i => i.id)).toEqual(['new']);
    expect(component.exhausted).toBeTrue();
  });

  it('a change searches again, keeping as many images as were loaded', async () => {
    await component.loadMore();
    gallery.search.calls.reset();
    changes.next();
    await settle();
    expect(gallery.search.calls.mostRecent().args.slice(1)).toEqual([0, 70]);
  });

  it('opens and closes the lightbox', () => {
    (fixture.nativeElement.querySelectorAll('.tile')[3] as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(component.openIndex).toBe(3);
    expect(fixture.nativeElement.querySelector('app-lightbox')).toBeTruthy();
    // In the app the lightbox's event closes it, which marks the view
    component.close();
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-lightbox')).toBeNull();
  });

  it('shows an error when the search fails', async () => {
    gallery.search.and.rejectWith(new Error('down'));
    params.next(convertToParamMap({}));
    await settle();
    expect(fixture.nativeElement.textContent).toContain('Die Bilder konnten nicht geladen werden.');
  });

  it('sizes a tile by its aspect ratio', () => {
    expect(component.flex(image('x'))).toBe('2 1 400px');
    expect(component.ratio({ ...image('y'), width: null })).toBe(1);
  });
});
