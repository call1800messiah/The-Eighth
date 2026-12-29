import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { provideRouter, Router } from '@angular/router';
import { of } from 'rxjs';

import { QuestListComponent } from './quest-list.component';
import { QuestsService } from '../../services/quests.service';
import { AuthService } from '../../../core/services/auth.service';
import { ToastService } from '../../../core/services/toast.service';
import { AccessStateService } from '../../../shared/services/access-state.service';
import { UiTreeComponent } from '../../../shared/ui/tree/tree.component';
import { createComponentTestProviders } from '../../../testing/supabase-test-helpers';

describe('QuestListComponent', () => {
  let fixture: ComponentFixture<QuestListComponent>;
  let setCompleted: jasmine.Spy;
  const el = () => fixture.nativeElement as HTMLElement;
  const names = () => Array.from(el().querySelectorAll('.ui-tree__name')).map(a => a.textContent!.trim());
  const clear = () => ['quests-filter', 'quests-showCompleted'].forEach(key => localStorage.removeItem(key));

  function render(isGM: boolean) {
    const done = { id: 'b', name: 'Botengang', type: 'task', description: '', completed: true, parent: { id: 'a' } };
    const open = { id: 'c', name: 'Suche', type: 'sub', description: '', completed: false, parent: { id: 'a' } };
    const quests = [
      { id: 'a', name: 'Entführung', type: 'main', description: 'Rettet die Baronin', completed: false, subQuests: [done, open] }, done, open,
    ];
    setCompleted = jasmine.createSpy('setCompleted').and.resolveTo({ success: true });
    TestBed.configureTestingModule({
      declarations: [QuestListComponent],
      imports: [UiTreeComponent],
      providers: [
        ...createComponentTestProviders(),
        // The real router: the helper mocks it, and links need it.
        provideRouter([]),
        Router,
        { provide: AuthService, useValue: { user$: of({ id: 'user-1', isGM }) } },
        { provide: AccessStateService, useValue: { watch: () => of({ state: 'all', names: [], sharedWith: [], ownerName: '' }), edit: () => undefined } },
        { provide: QuestsService, useValue: { getQuests: () => of(quests), loaded: () => true, setCompleted } },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    });
    fixture = TestBed.createComponent(QuestListComponent);
    fixture.detectChanges();
  }

  function showDone() {
    (el().querySelector('input[type=checkbox]') as HTMLInputElement).click();
    fixture.detectChanges();
  }

  beforeEach(clear);
  afterEach(clear);

  it('hides done quests until asked to show them, and remembers that', () => {
    render(false);
    expect(names()).toEqual(['Entführung', 'Suche']);
    showDone();
    expect(names()).toEqual(['Entführung', 'Botengang', 'Suche']);
    expect(localStorage.getItem('quests-showCompleted')).toBe('true');
  });

  it('shows a player no ticks, no progress, no counts and no button for a new quest', () => {
    render(false);
    showDone();
    expect(el().querySelector('[role=checkbox]')).toBeNull();
    expect(el().querySelector('.ui-tree__progress')).toBeNull();
    expect(el().querySelector('ui-tree')!.textContent).not.toMatch(/\d/);
    expect(el().querySelector('.te-btn--primary')).toBeNull();
    expect(el().querySelector('ui-access')).toBeNull();
    expect(el().querySelectorAll('.ui-tree__row--done').length).toBe(1);
  });

  it('gives the GM ticks and progress, and shows who can see each quest', () => {
    render(true);
    expect(el().querySelectorAll('.ui-tree .ui-access--all').length).toBe(2);
    expect(el().querySelector('.ui-tree__meta')!.textContent).toContain('1 von 2');
    (el().querySelectorAll('[role=checkbox]')[1] as HTMLButtonElement).click();
    expect(setCompleted).toHaveBeenCalledWith('c', true);
  });

  it('says so when a tick could not be saved', async () => {
    render(true);
    const toast = spyOn(TestBed.inject(ToastService), 'show');
    setCompleted.and.resolveTo({ success: false });
    await fixture.componentInstance.toggleDone({ id: 'c', name: 'Suche', link: '', children: [] });
    expect(toast).toHaveBeenCalledWith('Das Abenteuer wurde nicht geändert.');
  });

  it('filters by type label and description, too', () => {
    render(false);
    fixture.componentInstance.setFilter('hauptqueste baronin');
    fixture.detectChanges();
    expect(names()).toContain('Entführung');
    fixture.componentInstance.setFilter('main');
    fixture.detectChanges();
    expect(names()).toEqual([]);
  });
});
