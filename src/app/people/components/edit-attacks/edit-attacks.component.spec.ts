import { TestBed } from '@angular/core/testing';
import { EditAttacksComponent } from './edit-attacks.component';
import { PeopleService } from '../../services/people.service';
import { EnemySchemaService } from '../../../core/services/enemy-schema.service';

describe('EditAttacksComponent', () => {
  let people: jasmine.SpyObj<PeopleService>;
  const schema: any = {
    fields: [
      { key: 'mu', label: 'MU', type: 'number' },
      {
        key: 'attacks', label: 'Angriffe', type: 'group', repeat: true, fields: [
          { key: 'name', label: 'Name', type: 'text' },
          { key: 'at', label: 'AT', type: 'number' },
          { key: 'pa', label: 'PA', type: 'number' },
          { key: 'tp', label: 'TP', type: 'dice' },
        ],
      },
    ],
  };

  async function create(combatStats: any = { mu: 12, attacks: [{ id: 'a', name: 'Dreizack', at: 21, pa: 16, tp: '1W6+7' }] }) {
    people = jasmine.createSpyObj('PeopleService', ['updateAttacks']);
    people.updateAttacks.and.returnValue(Promise.resolve(true));
    TestBed.configureTestingModule({
      declarations: [EditAttacksComponent],
      providers: [
        { provide: PeopleService, useValue: people },
        { provide: EnemySchemaService, useValue: { getSchema: () => Promise.resolve(schema) } },
      ],
    });
    // The template's stat fields need the whole shared module; the logic is under test.
    TestBed.overrideComponent(EditAttacksComponent, { set: { template: '' } });
    const fixture = TestBed.createComponent(EditAttacksComponent);
    fixture.componentInstance.props = { id: 'p1', name: 'Uul', combatStats } as any;
    await fixture.componentInstance.ngOnInit();
    return fixture.componentInstance;
  }

  it('renders only the attacks group', async () => {
    const component = await create();
    expect(component.attacksSchema.fields.map((f) => f.key)).toEqual(['attacks']);
    expect(component.form.get('attacks')).not.toBeNull();
    expect(component.form.get('mu')).toBeNull();
  });

  it('shows the validator error and does not save invalid values', async () => {
    const component = await create();
    const attacks = component.form.get('attacks') as any;
    attacks.at(0).patchValue({ at: 'abc' });
    await component.save();
    expect(people.updateAttacks).not.toHaveBeenCalled();
    expect(component.errors.length).toBeGreaterThan(0);
  });

  it('saves valid attacks and dismisses', async () => {
    const component = await create();
    const dismissed = jasmine.createSpy('dismissed');
    component.dismissPopover.subscribe(dismissed);
    await component.save();
    expect(people.updateAttacks).toHaveBeenCalledWith(
      'p1',
      { mu: 12, attacks: [{ id: 'a', name: 'Dreizack', at: 21, pa: 16, tp: '1W6+7' }] },
      [jasmine.objectContaining({ name: 'Dreizack', at: 21, pa: 16, tp: '1W6+7' })],
    );
    expect(dismissed).toHaveBeenCalledWith(true);
  });

  it('stays open and says so when saving fails', async () => {
    const component = await create();
    people.updateAttacks.and.returnValue(Promise.resolve(false));
    const dismissed = jasmine.createSpy('dismissed');
    component.dismissPopover.subscribe(dismissed);
    await component.save();
    expect(component.errors).toEqual([{ label: '', message: 'Speichern ist fehlgeschlagen.' }]);
    expect(dismissed).not.toHaveBeenCalled();
  });
});
