import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { of } from 'rxjs';

import { EditQuestComponent } from './edit-quest.component';
import { QuestsService } from '../../services/quests.service';
import { createComponentTestProviders } from '../../../testing/supabase-test-helpers';

// The rich text editor has its own spec; without it the form needs no value accessor.
const QUEST_FORM = `
  <form [formGroup]="form">
    <select id="quest-parent" formControlName="parentId">
      <option [ngValue]="null">Nichts</option>
      @if (props.parent && !props.parent.name) { <option [ngValue]="props.parent.id">nicht sehen</option> }
      @for (quest of parents(); track quest.id) { <option [ngValue]="quest.id">{{ quest.name }}</option> }
    </select>
    @if (error()) { <p class="te-error"></p> }
  </form>`;

describe('EditQuestComponent', () => {
  let fixture: ComponentFixture<EditQuestComponent>;
  let component: EditQuestComponent;
  let store: jasmine.Spy;
  let dismissed: boolean[];
  const el = () => fixture.nativeElement as HTMLElement;
  const items = [
    { id: 'a', name: 'A' }, { id: 'b', name: 'B', parent: { id: 'a' } }, { id: 'c', name: 'C', parent: { id: 'b' } }, { id: 'x', name: 'X' },
  ];

  function render(props: any) {
    store = jasmine.createSpy('store').and.resolveTo({ success: true, id: 'new' });
    TestBed.configureTestingModule({
      declarations: [EditQuestComponent],
      imports: [ReactiveFormsModule],
      providers: [...createComponentTestProviders(), { provide: QuestsService, useValue: { getQuests: () => of(items), store } }],
      schemas: [NO_ERRORS_SCHEMA],
    }).overrideTemplate(EditQuestComponent, QUEST_FORM);
    fixture = TestBed.createComponent(EditQuestComponent);
    component = fixture.componentInstance;
    component.props = props;
    dismissed = [];
    component.dismissPopover.subscribe(saved => dismissed.push(saved));
    fixture.detectChanges();
  }

  const parents = () => Array.from(el().querySelectorAll('#quest-parent option')).map(o => o.textContent!.trim()[0]);

  it('needs a name', async () => {
    render({});
    await component.save();
    expect(store).not.toHaveBeenCalled();
  });

  it('makes a new quest a main quest, and one beneath another a sub-quest', async () => {
    render({ parent: { id: 'a', name: 'A' } });
    expect(component.form.value.type).toBe('sub' as any);
    component.props = {};
    component.ngOnInit();
    expect(component.form.value.type).toBe('main' as any);
  });

  it('never sends whether the quest is done: only the GM marks that', async () => {
    render({ id: 'b', name: 'B', completed: true });
    await component.save();
    expect('completed' in store.calls.mostRecent().args[0]).toBeFalse();
    expect(store.calls.mostRecent().args[1]).toBe('b');
  });

  it('offers neither the quest itself nor what is beneath it as parent', () => {
    render({ id: 'b', name: 'B', parent: { id: 'a', name: 'A' } });
    expect(parents()).toEqual(['N', 'A', 'X']);
  });

  it('keeps a parent the viewer cannot see', async () => {
    render({ id: 'b', name: 'B', parent: { id: 'hidden' } });
    expect(el().querySelector('#quest-parent')!.textContent).toContain('nicht sehen');
    await component.save();
    expect(store.calls.mostRecent().args[0].parentId).toBe('hidden');
  });

  it('stays open and says so when saving fails', async () => {
    render({ id: 'b', name: 'B' });
    store.and.resolveTo({ success: false });
    await component.save();
    fixture.detectChanges();
    expect(dismissed).toEqual([]);
    expect(el().querySelector('.te-error')).not.toBeNull();
  });
});
