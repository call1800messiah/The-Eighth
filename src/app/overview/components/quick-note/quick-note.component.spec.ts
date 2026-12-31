import { NO_ERRORS_SCHEMA } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ReactiveFormsModule } from '@angular/forms';
import { of } from 'rxjs';

import { ToastService } from '../../../core/services/toast.service';
import { UserService } from '../../../core/services/user.service';
import { NotesService } from '../../../notes/services/notes.service';
import { AccessStateService } from '../../../shared/services/access-state.service';
import { createComponentTestProviders } from '../../../testing/supabase-test-helpers';
import { QuickNoteComponent } from './quick-note.component';

describe('QuickNoteComponent', () => {
  let component: QuickNoteComponent;
  let store: jasmine.Spy;
  let changeMany: jasmine.Spy;
  let toast: jasmine.Spy;

  beforeEach(() => {
    store = jasmine.createSpy('store').and.resolveTo({ success: true, id: 'n1' });
    changeMany = jasmine.createSpy('changeMany').and.resolveTo(true);
    toast = jasmine.createSpy('show');
    TestBed.configureTestingModule({
      declarations: [QuickNoteComponent],
      imports: [ReactiveFormsModule],
      providers: [
        ...createComponentTestProviders(),
        { provide: NotesService, useValue: { store } },
        { provide: AccessStateService, useValue: { changeMany } },
        { provide: ToastService, useValue: { show: toast } },
        { provide: UserService, useValue: { getUsers: () => of([
          { id: 'user-1' }, { id: 'user-2' }, { id: 'gm', isGM: true }, { id: 'claude', isAssistant: true },
        ]) } },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    });
    TestBed.overrideComponent(QuickNoteComponent, { set: { template: '' } });
    component = TestBed.createComponent(QuickNoteComponent).componentInstance;
  });

  it('stores a private note and empties the form', async () => {
    component.form.setValue({ content: 'Wer war das?', category: ' Rätsel ', shared: false });
    await component.save();
    expect(store).toHaveBeenCalledOnceWith({ title: '', content: 'Wer war das?', category: 'Rätsel', owner: 'user-1' });
    expect(changeMany).not.toHaveBeenCalled();
    expect(component.form.getRawValue()).toEqual({ content: '', category: '', shared: false });
  });

  it('shares it with the other players only', async () => {
    component.form.patchValue({ content: 'x', shared: true });
    await component.save();
    expect(changeMany).toHaveBeenCalledOnceWith('note', ['n1'], ['user-2'], []);
    expect(toast).not.toHaveBeenCalled();
  });

  it('says so when the note was saved but not shared', async () => {
    changeMany.and.resolveTo(false);
    component.form.patchValue({ content: 'x', shared: true });
    await component.save();
    expect(toast).toHaveBeenCalledTimes(1);
  });

  it('keeps the text when saving fails, and ignores an empty note', async () => {
    await component.save();
    expect(store).not.toHaveBeenCalled();
    store.and.resolveTo({ success: false });
    component.form.patchValue({ content: 'x', shared: true });
    await component.save();
    expect(component.form.value.content).toBe('x');
    expect(changeMany).not.toHaveBeenCalled();
  });
});
