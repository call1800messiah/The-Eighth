import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { BehaviorSubject, of } from 'rxjs';
import { map } from 'rxjs/operators';
import { UntypedFormArray } from '@angular/forms';
import { mergeStats } from '@the-eighth/stat-blocks';

import { EditEnemyComponent } from './edit-enemy.component';
import { addGroupItem } from '../../../shared/utils/stat-form';
import { EnemyService } from '../../services/enemy.service';
import type { Enemy } from '../../models/enemy';
import { dsa4 } from '../../../../../libs/stat-blocks/testing/dsa4';

describe('EditEnemyComponent', () => {
  let enemyService: jasmine.SpyObj<EnemyService>;
  let router: jasmine.SpyObj<Router>;
  let enemies$: BehaviorSubject<Enemy[]>;

  const baseStats = {
    ini: '10+1W6', lep: 30, aup: 30, rs: 2, mr: 1, gs: '7', source: 'ZBA 120',
    attacks: [{ id: 'biss', name: 'Biss', kind: 'nah', at: 12, tp: '1W6+2' }],
  };
  const base: Enemy = {
    id: 'krieger', name: 'Krieger', category: 'Fußvolk', image: null, parentId: null,
    ownStats: baseStats, stats: baseStats, differs: [], status: 'published', owner: 'gm', variants: [],
  };

  async function create(props: any, schema = dsa4) {
    enemies$ = new BehaviorSubject<Enemy[]>([base]);
    enemyService = jasmine.createSpyObj('EnemyService', ['getSchema', 'getEnemies', 'getEnemyById', 'getRuleChoices', 'store']);
    enemyService.getSchema.and.returnValue(Promise.resolve(schema));
    enemyService.getEnemies.and.returnValue(enemies$);
    enemyService.getEnemyById.and.callFake(id => enemies$.pipe(map(list => list.find(enemy => enemy.id === id))));
    enemyService.getRuleChoices.and.returnValue(of([{ id: 'r1', name: 'Wuchtschlag' }]));
    enemyService.store.and.returnValue(Promise.resolve({ success: true, id: 'new' }));
    router = jasmine.createSpyObj('Router', ['navigate']);

    TestBed.configureTestingModule({
      declarations: [EditEnemyComponent],
      providers: [
        { provide: EnemyService, useValue: enemyService },
        { provide: Router, useValue: router },
      ],
    });
    // The template's rich-text editor needs the whole shared module; the
    // logic is what is under test here.
    TestBed.overrideComponent(EditEnemyComponent, { set: { template: '' } });
    const fixture = TestBed.createComponent(EditEnemyComponent);
    fixture.componentInstance.props = props;
    await fixture.componentInstance.ngOnInit();
    return fixture.componentInstance;
  }

  it('creates a base enemy with the whole stat block', async () => {
    const component = await create({});
    component.form.patchValue({ name: 'Ork', category: 'Fußvolk', stats: { ...baseStats, attacks: undefined, feats: 'wuchtschlag' } });
    await component.save();
    expect(enemyService.store).toHaveBeenCalledWith({
      name: 'Ork', category: 'Fußvolk', parentId: null,
      stats: { ini: '10+1W6', lep: 30, aup: 30, rs: 2, mr: 1, gs: '7', source: 'ZBA 120', feats: [{ ruleId: 'r1', name: 'Wuchtschlag' }] },
    }, undefined);
    expect(router.navigate).toHaveBeenCalledWith(['/enemies', 'new']);
  });

  it('starts a variant from the base and stores only what differs', async () => {
    const component = await create({ base });
    expect(component.form.get('stats.lep').value).toBe(30);
    expect(component.form.get('category').value).toBe('Fußvolk');
    component.form.patchValue({ name: 'Schamane', stats: { lep: 25 } });
    ((component.form.get('stats.attacks') as UntypedFormArray).at(0)).patchValue({ at: 10 });
    await component.save();
    expect(enemyService.store).toHaveBeenCalledWith({
      name: 'Schamane', category: 'Fußvolk', parentId: 'krieger',
      stats: { lep: 25, attacks: [{ id: 'biss', at: 10 }] },
    }, undefined);
  });

  it('edits a variant as its resolved stat block', async () => {
    const variant: Enemy = {
      ...base, id: 'schamane', name: 'Schamane', parentId: 'krieger',
      ownStats: { asp: 20 }, stats: { ...baseStats, asp: 20 }, base: { id: 'krieger', name: 'Krieger', stats: baseStats },
    };
    const component = await create({ enemy: variant });
    expect(component.form.get('stats.asp').value).toBe(20);
    component.form.patchValue({ stats: { asp: 25 } });
    await component.save();
    expect(enemyService.store).toHaveBeenCalledWith(
      { name: 'Schamane', category: 'Fußvolk', parentId: 'krieger', stats: { asp: 25 } }, 'schamane');
  });

  it('keeps inheriting newer base values and attacks when saving unrelated variant edits', async () => {
    const variant: Enemy = {
      ...base, id: 'schamane', name: 'Schamane', parentId: base.id,
      ownStats: { asp: 20 }, stats: { ...baseStats, asp: 20 },
      base: { id: base.id, name: base.name, stats: baseStats },
    };
    const component = await create({ enemy: variant });

    const newerStats = { ...baseStats, lep: 35, attacks: [{ id: 'klaue', name: 'Klaue', at: 14 }] };
    enemies$.next([{ ...base, ownStats: newerStats, stats: newerStats }]);
    component.form.patchValue({ stats: { asp: 25 } });
    await component.save();

    const [saved] = enemyService.store.calls.mostRecent().args;
    expect(saved.stats).toEqual({ asp: 25 });
    expect(mergeStats(dsa4, newerStats, saved.stats)).toEqual({ ...newerStats, asp: 25 });
  });

  it('names the field of a validation error and does not save', async () => {
    const component = await create({});
    component.form.patchValue({ name: 'Ork', stats: baseStats });
    addGroupItem(dsa4.fields.find((f) => f.key === 'attacks'), component.form.get('stats.attacks') as UntypedFormArray);
    (component.form.get('stats.attacks') as UntypedFormArray).at(0)
      .patchValue({ name: 'Biss', kind: 'magisch', at: 12, tp: '1W6' });
    await component.save();
    expect(component.errors).toEqual([{ label: 'Angriffe 1: Art', message: 'muss eins von nah, fern sein' }]);
    expect(enemyService.store).not.toHaveBeenCalled();
  });

  it('saves an invented enemy with nothing but a name', async () => {
    const component = await create({});
    component.form.patchValue({ name: 'Nebelgeist' });
    expect(component.form.valid).toBeTrue();
    await component.save();
    expect(component.errors).toEqual([]);
    expect(enemyService.store).toHaveBeenCalledWith({ name: 'Nebelgeist', category: '', parentId: null, stats: {} }, undefined);
  });

  it('does nothing without a schema', async () => {
    const component = await create({}, null);
    expect(component.schema).toBeNull();
    await component.save();
    expect(enemyService.store).not.toHaveBeenCalled();
  });
});
