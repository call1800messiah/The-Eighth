import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';

import { DataService } from '../../../core/services/data.service';
import { EditEventComponent } from './edit-event.component';
import { TimelineService } from '../../services/timeline.service';
import { createComponentTestProviders } from '../../../testing/supabase-test-helpers';

describe('EditEventComponent', () => {
  let component: EditEventComponent;
  let fixture: ComponentFixture<EditEventComponent>;
  let store: jasmine.Spy;
  let closed: jasmine.Spy;
  const event = { id: 'e1', owner: 'u1', content: 'x', type: 0, date: null, dateLegacy: 'alt' } as any;

  function open(props: any) {
    fixture = TestBed.createComponent(EditEventComponent);
    component = fixture.componentInstance;
    component.props = props;
    closed = jasmine.createSpy('closed');
    component.dismissPopover.subscribe(closed);
    fixture.detectChanges();
  }

  beforeEach(() => {
    store = jasmine.createSpy('store').and.resolveTo({ success: true });
    TestBed.configureTestingModule({
      declarations: [EditEventComponent],
      providers: [...createComponentTestProviders(), { provide: TimelineService, useValue: { store } }],
      schemas: [NO_ERRORS_SCHEMA],
    });
  });

  it('does not touch the old date text, nor type and timeline, of an event it changes', async () => {
    open({ parent: 't1', event });
    await component.save();
    const [stored, id] = store.calls.mostRecent().args;
    expect(id).toBe('e1');
    expect(stored).toEqual({ content: 'x', date: null, modified_at: jasmine.any(String) });
    expect(closed).toHaveBeenCalledOnceWith(true);
  });

  it('stores a new event on its timeline with the chosen date', async () => {
    open({ parent: 't1' });
    component.eventForm.setValue({ date: { day: 5, precision: 'day' }, content: 'x' });
    await component.save();
    expect(store.calls.mostRecent().args).toEqual([
      jasmine.objectContaining({ timeline_id: 't1', type: 0, date: { day: 5, precision: 'day' } }), undefined,
    ]);
  });

  it('does not save while the date is invalid', async () => {
    open({ parent: 't1', event });
    component.eventForm.controls.date.setErrors({ invalidDate: true });
    await component.save();
    expect(store).not.toHaveBeenCalled();
  });

  it('stays open when saving failed', async () => {
    store.and.resolveTo({ success: false });
    open({ parent: 't1', event });
    await component.save();
    fixture.detectChanges();
    expect(closed).not.toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('.te-error')).not.toBeNull();
  });

  it('deletes on the second click', async () => {
    open({ parent: 't1', event });
    const data = TestBed.inject(DataService) as any;
    await component.delete();
    expect(data.delete).not.toHaveBeenCalled();
    await component.delete();
    expect(data.delete).toHaveBeenCalledOnceWith('e1', 'historic_events');
    expect(closed).toHaveBeenCalledOnceWith(true);
  });
});
