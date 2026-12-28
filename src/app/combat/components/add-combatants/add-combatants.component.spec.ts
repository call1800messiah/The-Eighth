import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BehaviorSubject, of } from 'rxjs';

import { EnemySchemaService } from '../../../core/services/enemy-schema.service';
import { EnemyService } from '../../../enemies/services/enemy.service';
import { PeopleService } from '../../../people/services/people.service';
import { CombatService } from '../../services/combat.service';
import { AddCombatantsComponent } from './add-combatants.component';

describe('AddCombatantsComponent', () => {
  let fixture: ComponentFixture<AddCombatantsComponent>;
  let combat: any;
  let schema$: BehaviorSubject<any>;
  let dismissed: boolean[];
  const variant = { id: 'v', name: 'Schamane', parentId: 'ork', status: 'published', stats: { lep: 25 }, variants: [] };
  const ork = { id: 'ork', name: 'Ork', parentId: null, category: 'Fußvolk', status: 'published', stats: { ini: '10+1W6', lep: 30 }, variants: [variant] };
  const draft = { id: 'd', name: 'Entwurf', parentId: null, status: 'draft', stats: {}, variants: [] };
  const query = (selector: string) => fixture.nativeElement.querySelector(selector);
  const texts = (selector: string) => Array.from(fixture.nativeElement.querySelectorAll(selector) as NodeListOf<HTMLElement>).map(e => e.textContent!.trim());
  const segment = (name: string) => {
    (Array.from(fixture.nativeElement.querySelectorAll('.te-seg button')) as HTMLElement[]).find(b => b.textContent!.trim() === name)!.click();
    fixture.detectChanges();
  };
  const submit = async () => {
    query('form').dispatchEvent(new Event('submit', { cancelable: true }));
    await fixture.whenStable();
    fixture.detectChanges();
  };

  beforeEach(() => {
    schema$ = new BehaviorSubject<any>({ fields: [] });
    dismissed = [];
    combat = {
      getCombatants: () => of([{ id: 'c1', person: { id: 'fighting' } }]),
      addEnemies: jasmine.createSpy('addEnemies').and.resolveTo(true),
      addCombatant: jasmine.createSpy('addCombatant').and.resolveTo(true),
    };
    TestBed.configureTestingModule({
      imports: [AddCombatantsComponent],
      providers: [
        { provide: CombatService, useValue: combat },
        { provide: EnemyService, useValue: { getEnemies: () => of([ork, variant, draft]) } },
        { provide: EnemySchemaService, useValue: { schema$ } },
        { provide: PeopleService, useValue: { getPeople: () => of([
          { id: 'fighting', name: 'Im Kampf' }, { id: 'a', name: 'Alrik' }, { id: 't', name: 'Tau', pc: true },
        ]) } },
      ],
    });
    fixture = TestBed.createComponent(AddCombatantsComponent);
    fixture.componentInstance.dismissPopover.subscribe(ok => dismissed.push(ok));
    fixture.detectChanges();
  });

  it('lists published enemies by category, variants below their base', () => {
    expect(texts('.list h3')).toEqual(['Fußvolk']);
    expect(texts('.enemy')).toEqual(['Ork', 'Schamane']);
    expect(query('.variant').textContent).toContain('Schamane');
  });

  it('adds as many of the enemy as chosen and closes', async () => {
    query('.variant').click();
    (fixture.componentInstance as any).count.set(3);
    fixture.detectChanges();
    expect(query('[type="submit"]').textContent).toContain('3 hinzufügen');
    await submit();
    expect(combat.addEnemies).toHaveBeenCalledWith(variant, 3, true);
    expect(dismissed).toEqual([true]);
  });

  it('starts with the enemy it was opened for', () => {
    fixture.componentRef.setInput('props', { enemyId: 'ork' });
    fixture.detectChanges();
    expect(query('.preview').textContent).toContain('INI 10+1W6 · LE 30');
  });

  it('offers people who are not fighting yet, player characters first', async () => {
    segment('Personen');
    expect(texts('.person > span')).toEqual(['Tau', 'Alrik']);
    query('.person input').dispatchEvent(new Event('change'));
    fixture.detectChanges();
    await submit();
    expect(combat.addCombatant).toHaveBeenCalledOnceWith(jasmine.objectContaining({ id: 't' }));
  });

  it('adds a free combatant by name and stays open when that fails', async () => {
    combat.addCombatant.and.resolveTo(false);
    segment('Frei');
    expect(query('[type="submit"]').disabled).toBeTrue();
    query('input').value = ' Wache ';
    query('input').dispatchEvent(new Event('input'));
    fixture.detectChanges();
    await submit();
    expect(combat.addCombatant).toHaveBeenCalledWith('Wache');
    expect(query('[role="alert"]')).not.toBeNull();
    expect(dismissed).toEqual([]);
  });

  it('has no enemies without a stat block schema', () => {
    schema$.next(null);
    fixture.detectChanges();
    expect(texts('.te-seg button')).toEqual(['Personen', 'Frei']);
    expect(query('.person')).not.toBeNull();
  });
});
