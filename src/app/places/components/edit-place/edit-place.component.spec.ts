import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { of } from 'rxjs';

import { EditPlaceComponent } from './edit-place.component';
import { PlaceService } from '../../services/place.service';
import { createComponentTestProviders } from '../../../testing/supabase-test-helpers';

describe('EditPlaceComponent', () => {
  let fixture: ComponentFixture<EditPlaceComponent>;
  let component: EditPlaceComponent;
  let store: jasmine.Spy;
  let dismissed: boolean[];
  const el = () => fixture.nativeElement as HTMLElement;
  const items = [
    { id: 'a', name: 'A' }, { id: 'b', name: 'B', parent: { id: 'a' } }, { id: 'c', name: 'C', parent: { id: 'b' } }, { id: 'x', name: 'X' },
  ];

  function render(props: any) {
    store = jasmine.createSpy('store').and.resolveTo({ success: true, id: 'new' });
    TestBed.configureTestingModule({
      declarations: [EditPlaceComponent],
      imports: [ReactiveFormsModule],
      providers: [...createComponentTestProviders(), { provide: PlaceService, useValue: { getPlaces: () => of(items), store } }],
      schemas: [NO_ERRORS_SCHEMA],
    });
    fixture = TestBed.createComponent(EditPlaceComponent);
    component = fixture.componentInstance;
    component.props = props;
    dismissed = [];
    component.dismissPopover.subscribe(saved => dismissed.push(saved));
    fixture.detectChanges();
  }

  const parents = () => Array.from(el().querySelectorAll('#place-parent option')).map(o => o.textContent!.trim()[0]);

  it('needs a name', async () => {
    render({});
    await component.save();
    expect(store).not.toHaveBeenCalled();
  });

  it('saves a new place inside the one it was added from', async () => {
    render({ parent: { id: 'a', name: 'A' } });
    component.form.patchValue({ name: 'Hafen' });
    await component.save();
    expect(store).toHaveBeenCalledWith({ name: 'Hafen', inhabitants: '', parentId: 'a', type: 'place' }, undefined);
    expect(dismissed).toEqual([true]);
  });

  it('offers neither the place itself nor what is beneath it as parent', () => {
    render({ id: 'b', name: 'B', parent: { id: 'a', name: 'A' } });
    expect(parents()).toEqual(['N', 'A', 'X']);
  });

  it('keeps a parent the viewer cannot see', async () => {
    render({ id: 'b', name: 'B', parent: { id: 'hidden' } });
    expect(el().querySelector('#place-parent')!.textContent).toContain('nicht sehen');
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
