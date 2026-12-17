import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { of } from 'rxjs';

import { PersonComponent } from './person.component';
import { PeopleService } from '../../services/people.service';
import { ImageService } from '../../../core/services/image.service';
import { AchievementService } from '../../../achievements/services/achievement.service';
import { PopoverService } from '../../../core/services/popover.service';
import { EditSceneComponent } from '../edit-scene/edit-scene.component';
import { createComponentTestProviders } from '../../../testing/supabase-test-helpers';

describe('PersonComponent', () => {
  let component: PersonComponent;
  let fixture: ComponentFixture<PersonComponent>;
  let images: jasmine.SpyObj<ImageService>;
  let achievementService: jasmine.SpyObj<AchievementService>;
  let currentPerson: any;

  const person = {
    id: 'p1', name: 'Alrik Sohn', owner: 'user-2', relatives: {}, tags: [], attributes: [],
  };

  beforeEach(async () => {
    currentPerson = person;
    achievementService = jasmine.createSpyObj('AchievementService', ['getAchievementsForPerson']);
    achievementService.getAchievementsForPerson.and.returnValue(of([]));
    images = jasmine.createSpyObj('ImageService', ['watchTagged']);
    images.watchTagged.and.returnValue(of([]));

    await TestBed.configureTestingModule({
      declarations: [PersonComponent],
      providers: [
        ...createComponentTestProviders(),
        { provide: PeopleService, useValue: { getPersonById: () => of(currentPerson), getPeople: () => of([currentPerson]) } },
        { provide: ImageService, useValue: images },
        { provide: AchievementService, useValue: achievementService },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    fixture = TestBed.createComponent(PersonComponent);
    component = fixture.componentInstance;
    component.entityId = 'p1';
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('loads the scenes of the person', () => {
    expect(images.watchTagged).toHaveBeenCalledWith('person', 'p1', 'scene');
  });

  it('hides the Szenen tab when there are no scenes', () => {
    expect(fixture.nativeElement.querySelector('app-tab-panel#scenes')).toBeNull();
  });

  it('shows the Szenen tab when there are scenes', async () => {
    images.watchTagged.and.returnValue(of([
      { id: 's1', url: 'url', thumbUrl: 'thumb', caption: '', owner: 'user-1', people: ['p1'] } as any,
    ]));
    component.ngOnDestroy();
    component.ngOnInit();
    // Zoneless TestBed: state changed outside an event needs the view marked dirty
    fixture.componentRef.changeDetectorRef.markForCheck();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('app-tab-panel#scenes')).not.toBeNull();
  });

  describe('Achievements tab', () => {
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
      expect(fixture.nativeElement.querySelector('app-tab-panel#achievements')).toBeNull();
    });

    it('is hidden for a player character without achievements', () => {
      reload({ ...person, pc: true });
      expect(achievementService.getAchievementsForPerson).toHaveBeenCalledWith('p1');
      expect(fixture.nativeElement.querySelector('app-tab-panel#achievements')).toBeNull();
    });

    it('is shown for a player character with achievements', () => {
      achievementService.getAchievementsForPerson.and.returnValue(of([achievement] as any));
      reload({ ...person, pc: true });
      expect(fixture.nativeElement.querySelector('app-tab-panel#achievements')).not.toBeNull();
    });
  });

  it('offers "Szene hinzufügen" to users who do not own the person', () => {
    const entry = component.menu.actions.find(action => action.label === 'Szene hinzufügen');
    expect(entry).toBeDefined();
    expect(entry.restricted).toBeFalsy();

    entry.action();

    expect(TestBed.inject(PopoverService).showPopover).toHaveBeenCalledWith(
      'Szene hinzufügen', EditSceneComponent, { personId: 'p1' },
    );
  });
});
