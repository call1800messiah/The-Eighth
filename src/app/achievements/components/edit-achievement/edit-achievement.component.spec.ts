import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';

import { EditAchievementComponent } from './edit-achievement.component';
import { createComponentTestProviders } from '../../../testing/supabase-test-helpers';
import { AchievementService } from '../../services/achievement.service';
import { ToastService } from '../../../core/services/toast.service';
import { PopoverService } from '../../../core/services/popover.service';
import { ConfigService } from '../../../core/services/config.service';
import { EditImageComponent } from '../../../shared/components/edit-image/edit-image.component';

describe('EditAchievementComponent', () => {
  let component: EditAchievementComponent;
  let fixture: ComponentFixture<EditAchievementComponent>;
  let achievementService: any;
  let popover: any;

  function create(props: any) {
    fixture = TestBed.createComponent(EditAchievementComponent);
    component = fixture.componentInstance;
    component.props = props;
    spyOn(component.dismissPopover, 'emit');
    fixture.detectChanges();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [EditAchievementComponent],
      providers: createComponentTestProviders(),
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    achievementService = TestBed.inject(AchievementService);
    achievementService.store.and.returnValue(Promise.resolve({ success: true, id: 'new-id' }));
    popover = TestBed.inject(PopoverService);
    popover.canShow = jasmine.createSpy('canShow').and.returnValue(true);
  });

  it('should create', () => {
    create({});
    expect(component).toBeTruthy();
  });

  describe('form', () => {
    it('is invalid without a name', () => {
      create({});
      expect(component.achievementForm.valid).toBe(false);
      component.achievementForm.patchValue({ name: 'Neu' });
      expect(component.achievementForm.valid).toBe(true);
    });

    it('defaults the unlock date to today as an ISO date that save() can parse', () => {
      create({});
      const unlocked = component.achievementForm.value.unlocked;
      expect(unlocked).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    });

    it('stores a parseable date for a new achievement saved without touching the date', async () => {
      create({});
      component.achievementForm.patchValue({ name: 'Neu' });

      component.save();
      await achievementService.store.calls.mostRecent().returnValue;

      const stored = achievementService.store.calls.mostRecent().args[0];
      expect(stored.unlocked instanceof Date).toBe(true);
      expect(isNaN(stored.unlocked.getTime())).toBe(false);
    });
  });

  it('crops achievement images as PNG, keeping transparency', () => {
    expect(ConfigService.imageSettings.achievement.fileType).toBe('image/png');
  });

  describe('double clicks', () => {
    let resolveStore: (value: any) => void;

    beforeEach(() => {
      achievementService.store.and.returnValue(new Promise((resolve) => { resolveStore = resolve; }));
      create({});
      component.achievementForm.patchValue({ name: 'Neu' });
    });

    it('inserts a new achievement only once when the image button is clicked twice', async () => {
      const first = component.editImage();
      const second = component.editImage();
      expect(component.saving()).toBe(true);

      resolveStore({ success: true, id: 'new-id' });
      await Promise.all([first, second]);

      expect(achievementService.store).toHaveBeenCalledTimes(1);
      expect(popover.showPopover).toHaveBeenCalledTimes(1);
      expect(component.saving()).toBe(false);
    });

    it('ignores Speichern while the image button is still saving', async () => {
      const pending = component.editImage();
      component.save();

      resolveStore({ success: true, id: 'new-id' });
      await pending;

      expect(achievementService.store).toHaveBeenCalledTimes(1);
    });
  });

  it('keeps the form open and says so when saving fails', async () => {
    achievementService.store.and.returnValue(Promise.resolve({ success: false }));
    create({});
    component.achievementForm.patchValue({ name: 'Neu' });
    await component.save();
    expect(component.dismissPopover.emit).not.toHaveBeenCalled();
    expect((component as any).error()).toContain('nicht gespeichert');
  });

  describe('editImage()', () => {
    const existing = {
      id: 'a1',
      name: 'Drachentöter',
      description: '',
      icon: 'https://example.com/render/achievements/a1/drachentoter-x.jpg',
      iconId: 'img-a1',
      owner: 'u2',
      people: [],
      unlocked: new Date('2024-06-01'),
    };

    it('opens the cropper for an existing achievement without saving it', async () => {
      create(existing);

      await component.editImage();

      expect(achievementService.store).not.toHaveBeenCalled();
      expect(component.dismissPopover.emit).toHaveBeenCalledWith(true);
      expect(popover.showPopover).toHaveBeenCalledWith('Bild ändern', EditImageComponent, {
        target: { entityType: 'achievement', entityId: 'a1', role: 'icon', kind: 'icon' },
        cropperSettings: ConfigService.imageSettings.achievement,
        imageUrl: existing.icon,
        imageId: 'img-a1',
      });
    });

    it('stays open, saves nothing and says so while the panel holds another form', async () => {
      const toast = spyOn(TestBed.inject(ToastService), 'show');
      popover.canShow.and.returnValue(false);
      create(existing);
      component.achievementForm.markAsDirty();

      await component.editImage();

      expect(toast).toHaveBeenCalled();
      expect(achievementService.store).not.toHaveBeenCalled();
      expect(component.dismissPopover.emit).not.toHaveBeenCalled();
      expect(popover.showPopover).not.toHaveBeenCalled();
    });

    it('saves unsaved edits of an existing achievement before opening the cropper', async () => {
      create(existing);
      component.achievementForm.markAsDirty();

      await component.editImage();

      expect(achievementService.store).toHaveBeenCalledWith(jasmine.objectContaining({ owner: 'u2' }), 'a1');
      expect(popover.showPopover).toHaveBeenCalled();
    });

    it('saves a new achievement first and uploads against its new id', async () => {
      create({});
      component.achievementForm.patchValue({ name: 'Neu', unlocked: '2024-06-01' });

      await component.editImage();

      expect(achievementService.store).toHaveBeenCalledWith(jasmine.any(Object), undefined);
      const props = popover.showPopover.calls.mostRecent().args[2];
      expect(props.target).toEqual({ entityType: 'achievement', entityId: 'new-id', role: 'icon', kind: 'icon' });
      expect(props.imageUrl).toBeUndefined();
    });

    it('stays in the dialog when saving fails', async () => {
      achievementService.store.and.returnValue(Promise.resolve({ success: false }));
      create({});
      component.achievementForm.patchValue({ name: 'Neu', unlocked: '2024-06-01' });

      await component.editImage();

      expect(component.dismissPopover.emit).not.toHaveBeenCalled();
      expect(popover.showPopover).not.toHaveBeenCalled();
    });
  });
});
