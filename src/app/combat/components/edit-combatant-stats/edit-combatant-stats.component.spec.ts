import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import { EditCombatantStatsComponent } from './edit-combatant-stats.component';
import { CombatService } from '../../services/combat.service';
import { EnemyService } from '../../../enemies/services/enemy.service';
import { dsa4 } from '../../../../../libs/stat-blocks/testing/dsa4';

describe('EditCombatantStatsComponent', () => {
  let combat: jasmine.SpyObj<CombatService>;
  let enemies: jasmine.SpyObj<EnemyService>;

  const stats = { ini: '10+1W6', lep: 30, aup: 30, rs: 2, mr: 1, gs: '7' };

  async function create(combatantStats: any = stats) {
    combat = jasmine.createSpyObj('CombatService', ['updateStats', 'updateCombatantAttribute']);
    combat.updateStats.and.returnValue(Promise.resolve(true));
    enemies = jasmine.createSpyObj('EnemyService', ['getSchema', 'getRuleChoices', 'store']);
    enemies.getSchema.and.returnValue(Promise.resolve(dsa4));
    enemies.getRuleChoices.and.returnValue(of([{ id: 'r1', name: 'Wuchtschlag' }]));

    TestBed.configureTestingModule({
      imports: [EditCombatantStatsComponent],
      providers: [
        { provide: CombatService, useValue: combat },
        { provide: EnemyService, useValue: enemies },
      ],
    });
    // The template's stat fields need the whole shared module; the logic is under test.
    TestBed.overrideComponent(EditCombatantStatsComponent, { set: { template: '', imports: [] } });
    const fixture = TestBed.createComponent(EditCombatantStatsComponent);
    fixture.componentInstance.props = { id: 'c1', name: 'Ork 1', stats: combatantStats } as any;
    await fixture.componentInstance.ngOnInit();
    return fixture.componentInstance;
  }

  it('starts from the combatant stats', async () => {
    const component = await create();
    expect(component.form.get('lep').value).toBe(30);
    expect(component.form.get('ini').value).toBe('10+1W6');
  });

  it('saves the edited copy with updateStats and never touches the enemy', async () => {
    const component = await create();
    const dismissed = jasmine.createSpy('dismissed');
    component.dismissPopover.subscribe(dismissed);
    component.form.patchValue({ lep: 25 });

    await component.save();

    expect(combat.updateStats).toHaveBeenCalledWith('c1', { ...stats, lep: 25 });
    expect(enemies.store).not.toHaveBeenCalled();
    expect(dismissed).toHaveBeenCalled();
  });

  it('does not write the health attribute when lep changes', async () => {
    const component = await create();
    component.form.patchValue({ lep: 10 });
    await component.save();
    expect(combat.updateCombatantAttribute).not.toHaveBeenCalled();
  });

  it('keeps unknown keys of the copy', async () => {
    const component = await create({ ...stats, custom: 'x' });
    await component.save();
    expect(combat.updateStats).toHaveBeenCalledWith('c1', { ...stats, custom: 'x' });
  });

  it('does not save an invalid dice expression', async () => {
    const component = await create();
    component.form.patchValue({ ini: 'kaputt' });
    await component.save();
    expect(component.form.invalid).toBeTrue();
    expect(combat.updateStats).not.toHaveBeenCalled();
  });

  it('stays open and says so when saving fails', async () => {
    const component = await create();
    combat.updateStats.and.returnValue(Promise.resolve(false));
    const dismissed = jasmine.createSpy('dismissed');
    component.dismissPopover.subscribe(dismissed);
    await component.save();
    expect(component.errors).toEqual([{ label: '', message: 'Speichern ist fehlgeschlagen.' }]);
    expect(dismissed).not.toHaveBeenCalled();
  });
});
