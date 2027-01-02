import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { ToastService } from '../../../core/services/toast.service';
import { PersonPinsService } from '../../services/person-pins.service';
import { TagTargetService } from '../../../core/services/tag-target.service';
import { EntityImagesService } from '../../../shared/services/entity-images.service';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { of } from 'rxjs';

import { PersonComponent } from './person.component';
import { PeopleService } from '../../services/people.service';
import { AchievementService } from '../../../achievements/services/achievement.service';
import { createComponentTestProviders } from '../../../testing/supabase-test-helpers';
import { withViewport } from '../../../testing/viewport';

describe('PersonComponent', () => {
  let component: PersonComponent;
  let fixture: ComponentFixture<PersonComponent>;
  let achievementService: jasmine.SpyObj<AchievementService>;
  let currentPerson: any;

  const person = {
    id: 'p1', name: 'Alrik Sohn', owner: 'user-2', relatives: {}, tags: [], attributes: [],
  };

  beforeEach(async () => {
    currentPerson = person;
    achievementService = jasmine.createSpyObj('AchievementService', ['getAchievementsForPerson']);
    achievementService.getAchievementsForPerson.and.returnValue(of([]));

    await TestBed.configureTestingModule({
      declarations: [PersonComponent],
      providers: [
        ...createComponentTestProviders(),
        { provide: TagTargetService, useValue: { getTargetMap: () => of(new Map()) } },
        { provide: EntityImagesService, useValue: { watchAll: () => of({ images: [{ id: 'scene' }, { id: 'portrait' }], failed: false }), galleryParams: () => ({}), add: jasmine.createSpy() } },
        { provide: PeopleService, useValue: { getPersonById: () => of(currentPerson), getPeople: () => of([currentPerson]) } },
        { provide: AchievementService, useValue: achievementService },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    fixture = TestBed.createComponent(PersonComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('hides energies and combat until the role arrives, and hides them again on revocation', () => {
    const root: HTMLElement = fixture.nativeElement;
    const user = component.auth.user;
    expect(root.querySelector('app-stats')).toBeNull();
    expect(root.querySelector('nav').textContent).not.toContain('Kampf');
    user.isGM = true;
    fixture.componentRef.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    expect(root.querySelector('app-stats')).not.toBeNull();
    expect(root.querySelector('nav').textContent).toContain('Kampf');
    user.isGM = false;
    fixture.componentRef.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    expect(root.querySelector('app-stats')).toBeNull();
  });

  it('opens the actual portrait in the lightbox and keeps the selected tab', () => {
    component.person = { ...component.person, image: '/portrait.png', imageId: 'portrait' };
    fixture.componentRef.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    fixture.nativeElement.querySelector('button.portrait').click();
    fixture.detectChanges();
    const box = fixture.nativeElement.querySelector('app-lightbox');
    expect(box.index).toBe(1);
    box.dispatchEvent(new Event('closed'));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-lightbox')).toBeNull();
    expect(component.tab).toBe('Informationen');
  });

  it('checks name access separately for each relative as permissions change', () => {
    const user = component.auth.user;
    user.isGM = false;
    user.viewName = false;
    component.person = { ...component.person, owner: user.id, relatives: { siblings: [
      { id: 'a', name: 'Alma Beispiel', owner: 'other' },
      { id: 'b', name: 'Berta Muster', owner: user.id },
      { name: 'Clara Test' },
    ] } };
    const names = () => {
      fixture.componentRef.changeDetectorRef.markForCheck();
      fixture.detectChanges();
      return fixture.nativeElement.querySelector('.widgets section').textContent;
    };
    expect(names()).toContain('Alma');
    expect(names()).not.toContain('Beispiel');
    expect(names()).toContain('Berta Muster');
    expect(names()).not.toContain('Clara Test');
    user.viewName = true;
    expect(names()).toContain('Alma Beispiel');
    expect(names()).toContain('Clara Test');
    user.viewName = false;
    expect(names()).not.toContain('Beispiel');
    user.isGM = true;
    expect(names()).toContain('Alma Beispiel');
  });

  it('keeps opened tabs, and with them unsaved input, when the tab changes', () => {
    component.auth.user.isGM = true;
    const root: HTMLElement = fixture.nativeElement;
    const open = (label: string) => {
      fixture.componentRef.changeDetectorRef.markForCheck();
      fixture.detectChanges();
      Array.from(root.querySelectorAll<HTMLButtonElement>('nav button')).find(b => b.textContent.trim() === label).click();
      fixture.detectChanges();
    };
    const widget = root.querySelector<HTMLElement>('ui-info-widget');
    open('Werte');
    const stats = () => Array.from(root.querySelectorAll<HTMLElement>('app-stats')).find(el => el.getAttribute('mode') === 'values');
    const values = stats();
    expect(values.parentElement.hidden).toBeFalse();
    expect(widget.offsetParent).toBeNull();
    for (const label of ['Kampf', 'Bilder', 'Informationen']) open(label);
    expect(root.querySelector('ui-info-widget')).toBe(widget);
    expect(root.querySelector<HTMLElement>('.infos').hidden).toBeFalse();
    expect(stats()).toBe(values);
    expect(values.parentElement.hidden).toBeTrue();
  });

  it('says when a person does not exist or is not shared, but not while loading', () => {
    const people = TestBed.inject(PeopleService) as any;
    const load = (loaded: boolean) => {
      people.loaded = () => loaded;
      people.getPersonById = () => of(undefined);
      component.ngOnDestroy();
      component.ngOnInit();
      fixture.componentRef.changeDetectorRef.markForCheck();
      fixture.detectChanges();
      return fixture.nativeElement.textContent;
    };
    expect(load(false)).not.toContain('Person nicht gefunden');
    expect(load(true)).toContain('Person nicht gefunden');
    expect(fixture.nativeElement.querySelector('a[routerLink="/people"]')).not.toBeNull();
  });

  it('says when the images could not be loaded and tries again', () => {
    const watchAll = spyOn(component.images, 'watchAll').and.returnValue(of({ images: [], failed: true }));
    component.loadPhotos('p1');
    fixture.nativeElement.querySelector('nav button:last-child').click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role=alert]').textContent).toContain('nicht geladen');
    watchAll.and.returnValue(of({ images: [], failed: false }));
    fixture.nativeElement.querySelector('.retry').click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('ui-image-grid')).not.toBeNull();
  });

  for (const [width, phone] of [[390, true], [1200, false]] as const) {
    it(`${phone ? 'puts the Bilder label above' : 'keeps the Bilder label beside'} the buttons at ${width}px`, () => {
      fixture.nativeElement.querySelector('nav button:last-child').click();
      fixture.detectChanges();
      withViewport(width, doc => {
        const head = fixture.nativeElement.querySelector('.photos-head').cloneNode(true) as HTMLElement;
        doc.body.append(head);
        const label = head.querySelector('h2')!.getBoundingClientRect();
        const add = head.querySelector('.add-photos')!.getBoundingClientRect();
        expect(add.top >= label.bottom).toBe(phone);
      });
    });
  }

  it('uses the full image grid on Bilder', () => {
    fixture.nativeElement.querySelector('nav button:last-child').click();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('ui-image-grid')).not.toBeNull();
  });

  it('marks the images that are this person\'s portrait or banner', () => {
    const link = (entityId: string, role: string) => ({ links: [{ entityType: 'person', entityId, role }] }) as any;
    expect(component.roleOf(link('p1', 'portrait'))).toBe('Porträt');
    expect(component.roleOf(link('p1', 'depicts'))).toBeNull();
    expect(component.roleOf(link('other', 'portrait'))).toBeNull();
  });

  describe('Achievement medals', () => {
    const achievement = { id: 'a1', name: 'Drachentöter', icon: null, people: [] };

    function reload(next: any) {
      currentPerson = next;
      component.ngOnDestroy();
      component.ngOnInit();
      fixture.componentRef.changeDetectorRef.markForCheck();
      fixture.detectChanges();
    }

    it('is hidden for a non-player character, without loading achievements', () => {
      achievementService.getAchievementsForPerson.and.returnValue(of([achievement] as any));
      reload({ ...person, pc: false });
      expect(achievementService.getAchievementsForPerson).not.toHaveBeenCalled();
      expect(fixture.nativeElement.querySelector('app-person-achievements')).toBeNull();
    });

    it('is hidden for a player character without achievements', () => {
      reload({ ...person, pc: true });
      expect(achievementService.getAchievementsForPerson).toHaveBeenCalledWith('p1');
      expect(fixture.nativeElement.querySelector('app-person-achievements')).toBeNull();
    });

    it('is shown for a player character with achievements', () => {
      achievementService.getAchievementsForPerson.and.returnValue(of([achievement] as any));
      reload({ ...person, pc: true });
      expect(fixture.nativeElement.querySelector('app-person-achievements')).not.toBeNull();
    });
  });

  it('offers "Bild hinzufügen" to users who do not own the person: scenes tagged with them', () => {
    fixture.nativeElement.querySelector('nav button:last-child').click();
    fixture.detectChanges();
    fixture.nativeElement.querySelector('.add-photos').click();
    expect(component.images.add).toHaveBeenCalledWith('person', 'p1');
  });

  it('pins the person to the Übersicht, and says when that failed', async () => {
    const pins = TestBed.inject(PersonPinsService) as any;
    const toast = spyOn(TestBed.inject(ToastService), 'show');
    const pin: HTMLButtonElement = fixture.nativeElement.querySelector('.pin');
    expect(pin.getAttribute('aria-pressed')).toBe('false');
    pin.click();
    expect(pins.toggle).toHaveBeenCalledOnceWith('p1', true);
    pins.toggle.and.resolveTo(false);
    await component.togglePin('p1', true);
    expect(toast).toHaveBeenCalledTimes(1);
  });

  it('opens the tab a link asks for, and only the ones that exist', () => {
    fixture.destroy();
    const open = (tab: string) => {
      TestBed.inject(ActivatedRoute).snapshot = { queryParamMap: convertToParamMap({ tab }) } as any;
      const other = TestBed.createComponent(PersonComponent);
      other.componentInstance.auth.user.isGM = true;
      other.detectChanges();
      return other.componentInstance.tab;
    };
    expect(open('Kampf')).toBe('Kampf');
    expect(open('Unsinn')).toBe('Informationen');
  });
});
