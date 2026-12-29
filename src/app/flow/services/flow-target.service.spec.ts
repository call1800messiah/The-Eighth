import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { BehaviorSubject, EMPTY } from 'rxjs';

import { FlowTargetService } from './flow-target.service';
import { FlowService } from './flow.service';
import { AuthService } from '../../core/services/auth.service';
import { LiveSessionService } from '../../core/services/live-session.service';
import { ToastService } from '../../core/services/toast.service';

describe('FlowTargetService', () => {
  let service: FlowTargetService;
  let flows: jasmine.SpyObj<FlowService>;
  let toast: { show: jasmine.Spy };
  const flow: any = { id: 'f1', title: 'Konvoi', date: new Date(2020, 1, 1), items: [{ id: 'i', type: 'person', personId: 'p1', order: 0 }] };

  function setup({ isGM = true, url = '/flow/f1', running = null as string | null } = {}) {
    flows = jasmine.createSpyObj('FlowService', ['getFlows', 'addItem', 'hasItem']);
    flows.getFlows.and.returnValue(new BehaviorSubject([flow]));
    flows.addItem.and.resolveTo(true);
    flows.hasItem.and.callFake(async (_flow, item: any) =>
      item.personId === 'p1' || flows.addItem.calls.allArgs().some(([, added]: any) => JSON.stringify(added) === JSON.stringify(item)));
    toast = { show: jasmine.createSpy('show') };
    TestBed.configureTestingModule({
      providers: [
        { provide: FlowService, useValue: flows },
        { provide: AuthService, useValue: { user$: new BehaviorSubject({ id: 'u', isGM }) } },
        { provide: LiveSessionService, useValue: { live: signal(running && { flowId: running, title: 'x' }) } },
        { provide: ToastService, useValue: toast },
        { provide: Router, useValue: { url, events: EMPTY } },
      ],
    });
    service = TestBed.inject(FlowTargetService);
  }

  it('offers nothing to players and loads no flows for them', () => {
    setup({ isGM: false });
    expect(flows.getFlows).not.toHaveBeenCalled();
    expect(service.canAdd({ type: 'person', id: 'p2', name: 'B' })).toBeFalse();
  });

  it('adds an entry to the flow on screen', async () => {
    setup();
    await service.add({ type: 'place', id: 'l1', name: 'Gareth' });
    expect(flows.addItem).toHaveBeenCalledOnceWith('f1', { type: 'place', placeId: 'l1' });
    expect(toast.show.calls.mostRecent().args[0]).toContain('Gareth');
  });

  it('names a flow that is not on screen and links to it', async () => {
    setup({ url: '/people', running: 'f1' });
    await service.add({ type: 'note', id: 'n1', name: 'Plan' });
    expect(toast.show).toHaveBeenCalledWith(jasmine.stringContaining('Konvoi'),
      { link: { label: 'Ablauf öffnen', url: '/flow/f1' } });
  });

  it('adds neither what is there already nor what a flow cannot hold', async () => {
    setup();
    expect(service.contains({ type: 'person', id: 'p1', name: 'A' })).toBeTrue();
    await service.add({ type: 'person', id: 'p1', name: 'A' });
    await service.add({ type: 'rule', id: 'r1', name: 'R' });
    expect(service.canAdd({ type: 'enemy', id: 'e1', name: 'E' })).toBeFalse();
    expect(flows.addItem).not.toHaveBeenCalled();
    expect(toast.show).toHaveBeenCalledTimes(2);
  });

  it('adds nothing when the check for duplicates fails', async () => {
    setup();
    flows.hasItem.and.resolveTo(null);
    await service.add({ type: 'person', id: 'p2', name: 'B' });
    expect(flows.addItem).not.toHaveBeenCalled();
    expect(toast.show.calls.mostRecent().args[0]).toContain('konnte nicht');
  });

  it('adds once when asked twice in a row', async () => {
    setup();
    const ref = { type: 'person' as const, id: 'p2', name: 'B' };
    await Promise.all([service.add(ref), service.add(ref)]);
    expect(flows.addItem).toHaveBeenCalledTimes(1);
    expect(toast.show.calls.mostRecent().args[0]).toContain('steht schon');
  });

  it('adds different entries in quick succession one after the other', async () => {
    setup();
    let finish!: (ok: boolean) => void;
    flows.addItem.and.returnValues(new Promise<boolean>(resolve => finish = resolve), Promise.resolve(true));
    const first = service.add({ type: 'person', id: 'p2', name: 'B' });
    const second = service.add({ type: 'place', id: 'l1', name: 'Gareth' });
    await new Promise(resolve => setTimeout(resolve));
    expect(flows.addItem).toHaveBeenCalledTimes(1);
    finish(true);
    await Promise.all([first, second]);
    expect(flows.addItem.calls.allArgs().map(args => (args[1] as any).type)).toEqual(['person', 'place']);
  });
});
