import { ReactiveFormsModule } from '@angular/forms';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { SessionFormComponent } from './session-form.component';
import { FlowService } from '../../services/flow.service';

describe('SessionFormComponent', () => {
  let fixture: ComponentFixture<SessionFormComponent>;
  let flows: { storeFlow: jasmine.Spy };
  let saved: jasmine.Spy;

  function render(flow: any = null) {
    flows = { storeFlow: jasmine.createSpy('storeFlow').and.resolveTo({ success: true, id: 'f1' }) };
    TestBed.configureTestingModule({
      imports: [ReactiveFormsModule],
      declarations: [SessionFormComponent],
      providers: [{ provide: FlowService, useValue: flows }],
    });
    fixture = TestBed.createComponent(SessionFormComponent);
    fixture.componentRef.setInput('flow', flow);
    saved = jasmine.createSpy('saved');
    fixture.componentInstance.saved.subscribe(saved);
    fixture.detectChanges();
  }

  it('changes title and date of a session', async () => {
    render({ id: 'f1', title: 'Alt', date: new Date(2026, 2, 4) });
    expect(fixture.componentInstance.form.value).toEqual({ title: 'Alt', date: '2026-03-04' });
    fixture.componentInstance.form.controls.title.setValue(' Neu ');
    await fixture.componentInstance.save();
    expect(flows.storeFlow).toHaveBeenCalledOnceWith({ title: 'Neu', date: '2026-03-04' } as any, 'f1');
    expect(saved).toHaveBeenCalledOnceWith('f1');
  });

  it('needs a date, and stays open when saving failed', async () => {
    render();
    expect(fixture.componentInstance.form.value.date).toMatch(/^\d{4}-\d\d-\d\d$/);
    flows.storeFlow.and.resolveTo({ success: false });
    await fixture.componentInstance.save();
    fixture.detectChanges();
    expect(saved).not.toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('[role=alert]')).not.toBeNull();
    fixture.componentInstance.form.controls.date.setValue('');
    await fixture.componentInstance.save();
    expect(flows.storeFlow).toHaveBeenCalledTimes(1);
  });
});
