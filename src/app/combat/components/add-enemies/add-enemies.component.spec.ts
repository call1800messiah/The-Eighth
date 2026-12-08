import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { BehaviorSubject } from 'rxjs';

import { AddEnemiesComponent } from './add-enemies.component';
import { CombatService } from '../../services/combat.service';
import { EnemyService } from '../../../enemies/services/enemy.service';
import type { Enemy } from '../../../enemies/models/enemy';

function enemy(id: string, name: string, extra: Partial<Enemy> = {}): Enemy {
  return {
    id, name, category: 'Humanoide', image: null, parentId: null, ownStats: {}, stats: {},
    differs: [], status: 'published', owner: null, variants: [], ...extra,
  };
}

describe('AddEnemiesComponent', () => {
  let fixture: ComponentFixture<AddEnemiesComponent>;
  let component: AddEnemiesComponent;
  let enemies$: BehaviorSubject<Enemy[]>;
  let combat: { addEnemies: jasmine.Spy };

  const names = () => Array.from<HTMLElement>(fixture.nativeElement.querySelectorAll('.enemy')).map(el => el.textContent!.trim());
  const headings = () => Array.from<HTMLElement>(fixture.nativeElement.querySelectorAll('h4')).map(el => el.textContent!.trim());
  const submit = () => fixture.nativeElement.querySelector('button[type=submit]') as HTMLButtonElement;

  beforeEach(async () => {
    const variant = enemy('v1', 'Krieger (Elite)', { parentId: 'b1' });
    const draftVariant = enemy('v2', 'Krieger (Entwurf)', { parentId: 'b1', status: 'draft' });
    enemies$ = new BehaviorSubject<Enemy[]>([
      enemy('b1', 'Krieger', { variants: [variant, draftVariant] }),
      variant,
      draftVariant,
      enemy('b2', 'Wolf', { category: 'Tiere' }),
      enemy('b3', 'Entwurf', { status: 'draft' }),
      enemy('b4', 'Geist', { category: null }),
    ]);
    combat = { addEnemies: jasmine.createSpy('addEnemies').and.resolveTo(true) };

    await TestBed.configureTestingModule({
      declarations: [AddEnemiesComponent],
      imports: [ReactiveFormsModule],
      providers: [
        { provide: CombatService, useValue: combat },
        { provide: EnemyService, useValue: { getEnemies: () => enemies$ } },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    fixture = TestBed.createComponent(AddEnemiesComponent);
    component = fixture.componentInstance;
    spyOn(component.dismissPopover, 'emit');
    fixture.detectChanges();
  });

  it('lists published enemies by category with variants after their base', () => {
    expect(headings()).toEqual(['Humanoide', 'Tiere', 'Ohne Kategorie']);
    expect(names()).toEqual(['Krieger', 'Krieger (Elite)', 'Wolf', 'Geist']);
  });

  it('filters by name, case-insensitive', () => {
    component.form.controls.search.setValue('KRIE');
    fixture.detectChanges();
    expect(names()).toEqual(['Krieger', 'Krieger (Elite)']);
    expect(headings()).toEqual(['Humanoide']);
  });

  it('defaults to quantity 1 with INI rolling on', () => {
    expect(component.form.getRawValue().count).toBe(1);
    expect(component.form.getRawValue().rollInitiative).toBeTrue();
  });

  it('disables submit until an enemy is selected', () => {
    expect(submit().disabled).toBeTrue();
    (fixture.nativeElement.querySelector('.enemy') as HTMLElement).click();
    fixture.detectChanges();
    expect(submit().disabled).toBeFalse();
  });

  it('adds the chosen enemy and closes the popover', async () => {
    const wolf = enemies$.value[3];
    component.select(wolf);
    component.form.controls.count.setValue(3);
    await component.submit();
    expect(combat.addEnemies).toHaveBeenCalledWith(wolf, 3, true);
    expect(component.dismissPopover.emit).toHaveBeenCalledWith(true);
  });

  it('shows an error and stays open when adding fails', async () => {
    combat.addEnemies.and.resolveTo(false);
    (fixture.nativeElement.querySelector('.enemy') as HTMLElement).click();
    fixture.detectChanges();
    submit().click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(combat.addEnemies).toHaveBeenCalled();
    expect(component.dismissPopover.emit).not.toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('.error')).toBeTruthy();
  });

  it('enables submit again after a false result', async () => {
    combat.addEnemies.and.resolveTo(false);
    component.select(enemies$.value[3]);
    await component.submit();
    expect(component.saving).toBeFalse();
    expect(component.canSubmit).toBeTrue();
    expect(component.failed).toBeTrue();
  });

  it('shows an error, re-enables submit and stays open when adding throws', async () => {
    spyOn(console, 'error');
    combat.addEnemies.and.rejectWith(new Error('boom'));
    (fixture.nativeElement.querySelector('.enemy') as HTMLElement).click();
    fixture.detectChanges();
    submit().click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(combat.addEnemies).toHaveBeenCalled();
    expect(component.saving).toBeFalse();
    expect(submit().disabled).toBeFalse();
    expect(component.dismissPopover.emit).not.toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('.error')).toBeTruthy();
  });

  it('still submits an enemy without ini with rolling on', async () => {
    const wolf = enemies$.value[3];
    expect(wolf.stats['ini']).toBeUndefined();
    component.select(wolf);
    await component.submit();
    expect(combat.addEnemies).toHaveBeenCalledWith(wolf, 1, true);
  });

  it('rejects quantities outside 1 to 50', () => {
    component.select(enemies$.value[3]);
    for (const value of [0, 51, -2, 1.5, null]) {
      component.form.controls.count.setValue(value);
      expect(component.canSubmit).withContext(String(value)).toBeFalse();
    }
    for (const value of [1, 50]) {
      component.form.controls.count.setValue(value);
      expect(component.canSubmit).withContext(String(value)).toBeTrue();
    }
  });
});
