import { NO_ERRORS_SCHEMA } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute } from '@angular/router';
import { of } from 'rxjs';

import { FlowViewComponent } from './flow-view.component';
import { FlowService } from '../../services/flow.service';
import { PopoverService } from '../../../core/services/popover.service';
import { NavigationService } from '../../../core/services/navigation.service';
import { AuthService } from '../../../core/services/auth.service';

describe('FlowViewComponent', () => {
  let component: FlowViewComponent;
  let fixture: ComponentFixture<FlowViewComponent>;
  let flowServiceSpy: jasmine.SpyObj<FlowService>;
  let popoverServiceSpy: jasmine.SpyObj<PopoverService>;
  let authSpy: { user: any };

  beforeEach(async () => {
    const flowSpy = jasmine.createSpyObj('FlowService', [
      'getFlowById',
      'getEnrichedFlowItems',
      'addItem',
      'removeItem',
      'reorderItems'
    ]);
    const popoverSpy = jasmine.createSpyObj('PopoverService', ['showPopover']);
    const navigationSpy = jasmine.createSpyObj('NavigationService', ['setPageLabel']);
    authSpy = { user: { id: 'u1', name: 'Test', isGM: true } };

    flowSpy.getFlowById.and.returnValue(of({ id: 'flow1', date: new Date(), title: 'Test Flow' }));
    flowSpy.getEnrichedFlowItems.and.returnValue(of([]));

    await TestBed.configureTestingModule({
      schemas: [NO_ERRORS_SCHEMA],
      declarations: [ FlowViewComponent ],
      providers: [
        { provide: FlowService, useValue: flowSpy },
        { provide: PopoverService, useValue: popoverSpy },
        { provide: NavigationService, useValue: navigationSpy },
        { provide: AuthService, useValue: authSpy },
        { provide: ActivatedRoute, useValue: { paramMap: of({ get: () => 'flow1' }) } },
      ]
    })
    .compileComponents();

    flowServiceSpy = TestBed.inject(FlowService) as jasmine.SpyObj<FlowService>;
    popoverServiceSpy = TestBed.inject(PopoverService) as jasmine.SpyObj<PopoverService>;
  });

  beforeEach(() => {
    fixture = TestBed.createComponent(FlowViewComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should load enriched flow items on init', () => {
    expect(flowServiceSpy.getEnrichedFlowItems).toHaveBeenCalledWith('flow1');
  });

  it('should open AddFlowItemComponent modal when Add Item clicked', () => {
    component.showAddItemModal();
    expect(popoverServiceSpy.showPopover).toHaveBeenCalled();
  });

  it('should remove item via flow service', async () => {
    flowServiceSpy.removeItem.and.returnValue(Promise.resolve(true));
    component.removeItem('item1');
    expect(flowServiceSpy.removeItem).toHaveBeenCalledWith('flow1', 'item1');
  });

  describe('reordering', () => {
    const drop = { previousIndex: 0, currentIndex: 1, container: { data: [{ id: 'a', order: 0 }, { id: 'b', order: 1 }] } } as any;

    it('is allowed for a GM without a filter', () => {
      expect(component.canReorder).toBeTrue();
    });

    it('is never allowed for a player', () => {
      authSpy.user = { id: 'u2', name: 'Spieler', isGM: false };
      expect(component.canReorder).toBeFalse();
      component.onDrop(drop);
      expect(flowServiceSpy.reorderItems).not.toHaveBeenCalled();
    });

    it('follows a GM role that arrives after creation', () => {
      authSpy.user = { id: 'u1', name: 'Test' };
      expect(component.canReorder).toBeFalse();
      authSpy.user = { id: 'u1', name: 'Test', isGM: true };
      expect(component.canReorder).toBeTrue();
    });

    it('is not allowed while a filter is set', () => {
      component.onFilterChanged('Alrik');
      expect(component.canReorder).toBeFalse();
      component.onFilterChanged('');
    });
  });

    describe('filter', () => {
    const person = { id: 'i1', type: 'person', entity: { name: 'Alrik', description: 'Ritter aus Gareth' } };
    const note = { id: 'i2', type: 'note', entity: { title: 'Gerücht', content: 'Gareth brennt' } };
    const missing = { id: 'i3', type: 'quest', entity: null };
    const ids = (text: string) => (component as any).filterItems([person, note, missing], text).map((i: any) => i.id);

    it('keeps every item, even without an entity, when the filter is empty', () => {
      expect(ids('  ')).toEqual(['i1', 'i2', 'i3']);
    });

    it('filters by query across the entity fields', () => {
      expect(ids('gareth ritter')).toEqual(['i1']);
      expect(ids('alrik | gerücht')).toEqual(['i1', 'i2']);
    });

    it('hides items without an entity whenever a filter is set', () => {
      expect(ids('-alrik')).toEqual(['i2']);
    });
  });
});
