import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { BehaviorSubject, of } from 'rxjs';

import { QuestComponent } from './quest.component';
import { EditQuestComponent } from '../edit-quest/edit-quest.component';
import { QuestsService } from '../../services/quests.service';
import { InfoType } from '../../../core/enums/info-type.enum';
import { AuthService } from '../../../core/services/auth.service';
import { DataService } from '../../../core/services/data.service';
import { MentionService } from '../../../core/services/mention.service';
import { PopoverService } from '../../../core/services/popover.service';
import { UiPageHeaderComponent } from '../../../shared/ui/page-header/page-header.component';
import { AccessStateService } from '../../../shared/services/access-state.service';
import { UiTreeComponent } from '../../../shared/ui/tree/tree.component';
import { createComponentTestProviders } from '../../../testing/supabase-test-helpers';

describe('QuestComponent', () => {
  let fixture: ComponentFixture<QuestComponent>;
  let setCompleted: jasmine.Spy;
  const el = () => fixture.nativeElement as HTMLElement;
  const uuid = (n: number) => `11111111-2222-4333-8444-00000000000${n}`;
  const Q1 = uuid(1), KATUN = uuid(2), HARBOUR = uuid(3), HIDDEN = uuid(4);

  function render(user: any) {
    const done = { id: 'b', name: 'Botengang', type: 'task', description: '', completed: true, parent: { id: Q1, name: 'Entführung' } };
    const open = { id: 'c', name: 'Suche', type: 'sub', description: '', completed: false, parent: { id: Q1, name: 'Entführung' } };
    const quests = [
      {
        id: Q1, name: 'Entführung', type: 'main', completed: false, owner: 'gm', subQuests: [done, open],
        description: `[Katun](mention:person/${KATUN}) sucht [sich selbst](mention:quest/${Q1}) und [wen](mention:person/${HIDDEN})`,
      }, done, open,
    ];
    const infos = new Map([[InfoType.Note, [
      { id: 'i1', content: `Am [Hafen](mention:place/${HARBOUR}) bei [Katun](mention:person/${KATUN})`, owner: 'gm' },
    ]]]);
    setCompleted = jasmine.createSpy('setCompleted').and.resolveTo({ success: true });
    TestBed.configureTestingModule({
      declarations: [QuestComponent],
      imports: [UiPageHeaderComponent, UiTreeComponent],
      providers: [
        ...createComponentTestProviders(),
        // The real router: the helper mocks it, and links need it.
        provideRouter([]),
        Router,
        { provide: AuthService, useValue: { user$: of({ id: 'user-1', isGM: false, ...user }) } },
        { provide: ActivatedRoute, useValue: { paramMap: new BehaviorSubject(convertToParamMap({ id: Q1 })) } },
        { provide: DataService, useValue: { getInfos: () => of(infos) } },
        {
          provide: MentionService,
          useValue: {
            getTargets: () => of([
              { entityType: 'person', entityId: KATUN, name: 'Katun Drago', owner: 'gm' },
              { entityType: 'place', entityId: HARBOUR, name: 'Hafen' },
              { entityType: 'quest', entityId: Q1, name: 'Entführung' },
            ]),
          },
        },
        { provide: AccessStateService, useValue: { watch: () => of({ state: 'all', names: [], sharedWith: [], ownerName: '' }), edit: () => undefined } },
        { provide: QuestsService, useValue: { getQuests: () => of(quests), loaded: () => true, setCompleted } },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    });
    fixture = TestBed.createComponent(QuestComponent);
    fixture.detectChanges();
  }

  it('shows a player no ticks, no progress, no counts and nothing to mark done', () => {
    render({});
    expect(el().querySelector('.complete')).toBeNull();
    expect(el().querySelector('.progress')).toBeNull();
    expect(el().querySelector('[role=checkbox]')).toBeNull();
    expect(el().querySelector('.subs')!.textContent).not.toMatch(/\d/);
  });

  it('lets only the GM mark the quest done, not even its owner', () => {
    render({ id: 'gm' });
    expect(el().querySelector('[aria-label="Abenteuer bearbeiten"]')).not.toBeNull();
    expect(el().querySelector('.complete')).toBeNull();
    TestBed.resetTestingModule();
    render({ isGM: true });
    expect(el().querySelector('.progress')!.textContent).toContain('1 von 2 Teilabenteuern erledigt');
    (el().querySelector('.complete') as HTMLButtonElement).click();
    expect(setCompleted).toHaveBeenCalledWith(Q1, true);
  });

  it('shows open sub-quests and folds the done ones away', () => {
    render({});
    const names = () => Array.from(el().querySelectorAll('.ui-tree__name')).map(a => a.textContent!.trim());
    expect(names()).toEqual(['Suche']);
    (el().querySelector('.subs [aria-expanded]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(names()).toEqual(['Suche', 'Botengang']);
  });

  it('lists who and what its texts mention, once, as far as the viewer can see them', () => {
    render({});
    expect(Array.from(el().querySelectorAll('.chips a')).map(a => a.textContent)).toEqual(['Hafen', 'Katun']);
  });

  it('adds a sub-quest under itself', () => {
    render({ isGM: true });
    (el().querySelector('.subs .te-add') as HTMLButtonElement).click();
    expect(TestBed.inject(PopoverService).showPopover).toHaveBeenCalledWith(
      'Neues Teilabenteuer von Entführung', EditQuestComponent, { parent: { id: Q1, name: 'Entführung' } });
  });
});
