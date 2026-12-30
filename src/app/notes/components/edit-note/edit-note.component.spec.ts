import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';

import { of } from 'rxjs';

import { EditNoteComponent } from './edit-note.component';
import { DataService } from '../../../core/services/data.service';
import { NotesService } from '../../services/notes.service';
import { createComponentTestProviders } from '../../../testing/supabase-test-helpers';

describe('EditNoteComponent', () => {
  let component: EditNoteComponent;
  let fixture: ComponentFixture<EditNoteComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [EditNoteComponent],
      providers: createComponentTestProviders(),
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    fixture = TestBed.createComponent(EditNoteComponent);
    component = fixture.componentInstance;
    component.props = {} as any;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});

describe('EditNoteComponent saving', () => {
  let fixture: ComponentFixture<EditNoteComponent>;
  let store: jasmine.Spy;
  let closed: jasmine.Spy;

  function create(props: any) {
    store = jasmine.createSpy('store').and.resolveTo({ success: true, id: 'new' });
    closed = jasmine.createSpy('closed');
    TestBed.configureTestingModule({
      declarations: [EditNoteComponent],
      providers: [...createComponentTestProviders(), { provide: NotesService, useValue: { store, getNotes: () => of([]) } }],
      schemas: [NO_ERRORS_SCHEMA],
    });
    fixture = TestBed.createComponent(EditNoteComponent);
    fixture.componentRef.setInput('props', props);
    fixture.componentInstance.dismissPopover.subscribe(closed);
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  it('hands a new note to onSave and closes', async () => {
    const onSave = jasmine.createSpy('onSave');
    const component = create({ onSave });
    component.noteForm.patchValue({ content: ' Text ', category: ' Zitat ' });
    await component.save();
    expect(store.calls.mostRecent().args[0]).toEqual(jasmine.objectContaining({ content: ' Text ', category: 'Zitat', owner: 'user-1' }));
    expect(onSave).toHaveBeenCalledOnceWith(jasmine.objectContaining({ id: 'new' }));
    expect(closed).toHaveBeenCalledWith(true);
  });

  it('stays open with an error when saving fails', async () => {
    const component = create({ id: 'n', owner: 'u', content: 'Text' });
    store.and.resolveTo({ success: false });
    await component.save();
    fixture.detectChanges();
    expect(closed).not.toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('[role="alert"]').textContent).toContain('nicht gespeichert');
  });

  it('reports unsaved text, and none once it is back as it was', () => {
    const component = create({ id: 'n', content: 'Text' });
    const dirty: boolean[] = [];
    component.dirtyChange.subscribe(value => dirty.push(value));
    component.noteForm.patchValue({ content: 'Anders' });
    component.noteForm.patchValue({ content: 'Text' });
    expect(dirty).toEqual([true, false]);
  });

  it('deletes only at the second click', async () => {
    const component = create({ id: 'n', content: 'Text' });
    const remove = TestBed.inject(DataService).delete as jasmine.Spy;
    remove.and.resolveTo(true);
    await component.delete();
    expect(remove).not.toHaveBeenCalled();
    await component.delete();
    expect(remove).toHaveBeenCalledOnceWith('n', 'notes');
    expect(closed).toHaveBeenCalledWith(true);
  });
});
