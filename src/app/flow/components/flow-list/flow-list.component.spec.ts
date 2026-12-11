import { NO_ERRORS_SCHEMA } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import { FlowListComponent } from './flow-list.component';
import { FlowService } from '../../services/flow.service';
import { createComponentTestProviders } from '../../../testing/supabase-test-helpers';

describe('FlowListComponent', () => {
  let component: FlowListComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [FlowListComponent],
      providers: [
        ...createComponentTestProviders(),
        { provide: FlowService, useValue: { getFlows: () => of([]) } },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
    component = TestBed.createComponent(FlowListComponent).componentInstance;
  });

  it('filters by query across title and date', () => {
    const first = { id: 'a', title: 'Ankunft in Gareth', date: new Date(2026, 2, 14) };
    const second = { id: 'b', title: 'Abreise aus Gareth', date: new Date(2026, 3, 4) };
    const ids = (text: string) => (component as any).filterFlowsByText([[first, second], text]).map((f: any) => f.id);
    expect(ids('gareth 14.3.2026')).toEqual(['a']);
    expect(ids('gareth -abreise')).toEqual(['a']);
  });
});
