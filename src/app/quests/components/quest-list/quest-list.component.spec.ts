import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';

import { QuestListComponent } from './quest-list.component';
import { createComponentTestProviders } from '../../../testing/supabase-test-helpers';

describe('QuestListComponent', () => {
  let component: QuestListComponent;
  let fixture: ComponentFixture<QuestListComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [QuestListComponent],
      providers: createComponentTestProviders(),
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    fixture = TestBed.createComponent(QuestListComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('filters by query across name, type and description', () => {
    const rescue = { id: 'a', name: 'Die Entführung', type: 'main', description: 'Rettet die Baronin' };
    const errand = { id: 'b', name: 'Botengang', type: 'task', description: 'Ein Brief an die Baronin' };
    const ids = (text: string) => (component as any).filterQuestsByText([[rescue, errand], text]).map((q: any) => q.id);
    expect(ids('hauptqueste baronin')).toEqual(['a']);
    expect(ids('baronin -brief')).toEqual(['a']);
  });

  it('matches the type label, not its key', () => {
    const errand = { id: 'b', name: 'Botengang', type: 'task', description: null };
    const ids = (text: string) => (component as any).filterQuestsByText([[errand], text]).map((q: any) => q.id);
    expect(ids('aufgabe')).toEqual(['b']);
    expect(ids('task')).toEqual([]);
  });
});
