import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { mergeStats } from '@the-eighth/stat-blocks';

import { dsa4 } from '../../../../../libs/stat-blocks/testing/dsa4';
import { enemySections } from '../../enemy-sections';
import type { Enemy } from '../../models/enemy';
import { EnemyService } from '../../services/enemy.service';
import { EnemySectionComponent } from './enemy-section.component';

describe('EnemySectionComponent', () => {
  let fixture: ComponentFixture<EnemySectionComponent>;
  let component: any;
  let store: jasmine.Spy;
  const baseStats = { ini: '10+1W6', lep: 30, rs: 2, special: 'Zäh', attacks: [{ id: 'biss', name: 'Biss', kind: 'nah', at: 12, tp: '1W6+2' }] };
  const base: Enemy = {
    id: 'krieger', name: 'Krieger', category: 'Fußvolk', image: null, parentId: null,
    ownStats: baseStats, stats: baseStats, collection: 'enemies', access: [], differs: [], status: 'published', owner: 'gm', variants: [],
  };
  const variant: Enemy = {
    ...base, id: 'schamane', name: 'Schamane', parentId: 'krieger', ownStats: { asp: 20 }, stats: { ...baseStats, asp: 20 },
    base: { id: 'krieger', name: 'Krieger', stats: baseStats },
  };

  function render(enemy: Enemy, key = 'combat') {
    store = jasmine.createSpy('store').and.resolveTo({ success: true, id: enemy.id });
    TestBed.configureTestingModule({
      declarations: [EnemySectionComponent],
      providers: [{ provide: EnemyService, useValue: { store, getRuleChoices: () => of([]) } }],
    });
    // The fields need the whole shared module; the logic is under test.
    TestBed.overrideComponent(EnemySectionComponent, { set: { template: '' } });
    fixture = TestBed.createComponent(EnemySectionComponent);
    fixture.componentRef.setInput('enemy', enemy);
    fixture.componentRef.setInput('schema', dsa4);
    fixture.componentRef.setInput('section', enemySections(dsa4, []).find(section => section.key === key)!);
    fixture.detectChanges();
    component = fixture.componentInstance;
  }

  it('saves its fields and keeps every other one', async () => {
    render(base);
    component.edit();
    component.form().patchValue({ lep: 35 });
    await component.save();
    expect(store).toHaveBeenCalledWith({ name: 'Krieger', category: 'Fußvolk', stats: { ...baseStats, lep: 35 } }, 'krieger');
    expect(component.form()).toBeNull();
  });

  it('edits a variant as resolved values and stores only what differs', async () => {
    render(variant);
    component.edit();
    expect(component.form().get('asp').value).toBe(20);
    component.form().patchValue({ asp: 25 });
    await component.save();
    expect(store.calls.mostRecent().args[0].stats).toEqual({ asp: 25 });
  });

  it('keeps inheriting newer base values when saving unrelated edits', async () => {
    render(variant);
    component.edit();
    const newer = { ...baseStats, lep: 35 };
    fixture.componentRef.setInput('enemy', { ...variant, stats: { ...newer, asp: 20 }, base: { ...variant.base!, stats: newer } });
    fixture.detectChanges();
    component.form().patchValue({ asp: 25 });
    await component.save();
    const saved = store.calls.mostRecent().args[0].stats;
    expect(saved).toEqual({ asp: 25 });
    expect(mergeStats(dsa4, newer, saved)).toEqual({ ...newer, asp: 25 });
  });

  it('keeps the input and says so when saving fails', async () => {
    render(base);
    store.and.resolveTo({ success: false });
    component.edit();
    component.form().patchValue({ lep: 35 });
    await component.save();
    expect(component.errors()[0].message).toContain('fehlgeschlagen');
    expect(component.form().get('lep').value).toBe(35);
  });

  it('does not save an invalid dice expression', async () => {
    render(base);
    component.edit();
    component.form().patchValue({ ini: 'kaputt' });
    await component.save();
    expect(store).not.toHaveBeenCalled();
  });
});
