import { NO_ERRORS_SCHEMA, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BehaviorSubject, of } from 'rxjs';

import { LookupPanelComponent } from './lookup-panel.component';
import { AuthService } from '../../services/auth.service';
import { LookupService } from '../../services/lookup.service';
import { MentionService } from '../../services/mention.service';
import { PanelService } from '../../services/panel.service';
import { ToastService } from '../../services/toast.service';
import { FlowTargetService } from '../../../flow/services/flow-target.service';
import { PeopleService } from '../../../people/services/people.service';
import { RulesService } from '../../../rules/services/rules.service';

describe('LookupPanelComponent', () => {
  let fixture: ComponentFixture<LookupPanelComponent>;
  let element: HTMLElement;
  let lookup: LookupService;
  let user$: BehaviorSubject<any>;
  let flow: any;
  const texts = (selector: string) => Array.from(element.querySelectorAll(selector)).map(el => el.textContent!.trim());
  const selected = () => element.querySelector('[aria-selected=true] .hit-name')?.textContent;
  const field = () => element.querySelector('input')!;

  async function settle() {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  async function search(text: string) {
    field().value = text;
    field().dispatchEvent(new Event('input'));
    await settle();
  }

  async function press(key: string, init: KeyboardEventInit = {}) {
    field().dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init }));
    await settle();
  }

  beforeEach(async () => {
    user$ = new BehaviorSubject<any>({ id: 'gm', isGM: true });
    flow = {
      target: signal({ flow: { title: 'Konvoi', date: new Date() }, onScreen: false }),
      canAdd: (ref: any) => ref.type !== 'rule', contains: (ref: any) => ref.id === 'l1', add: jasmine.createSpy('add'),
    };
    TestBed.configureTestingModule({
      declarations: [LookupPanelComponent],
      schemas: [NO_ERRORS_SCHEMA],
      providers: [
        { provide: AuthService, useValue: { user$ } },
        { provide: ToastService, useValue: { show: () => {} } },
        { provide: FlowTargetService, useValue: flow },
        { provide: PeopleService, useValue: { getPeople: () => of([{ id: 'p1', name: 'Tajura Nequa', title: 'Rätin', profession: 'Händlerin', owner: 'x' }]) } },
        { provide: MentionService, useValue: { getTargets: () => of([
          { entityType: 'person', entityId: 'p1', name: 'Tajura Nequa' },
          { entityType: 'place', entityId: 'l1', name: 'Nequaria' },
          { entityType: 'note', entityId: 'n1', name: 'Plan', searchText: 'Reise nach Nequaria' },
        ]) } },
        { provide: RulesService, useValue: { getDynamicRules: () => of([{ id: 'r1', name: 'Schwimmen', type: 'skill' }]) } },
      ],
    });
    fixture = TestBed.createComponent(LookupPanelComponent);
    element = fixture.nativeElement;
    document.body.appendChild(element);
    lookup = TestBed.inject(LookupService);
    await settle();
  });

  afterEach(() => element.remove());

  it('is ready to type when it opens', () => {
    expect(document.activeElement).toBe(field());
    expect(element.querySelector('.hit')).toBeNull();
  });

  it('groups the hits by type, marks the words and preselects the first', async () => {
    await search('nequ');
    expect(texts('.te-chip')).toEqual(['Alle · 3', 'Orte', 'Personen', 'Notizen']);
    expect(texts('.hit-name')).toEqual(['Nequaria', 'Tajura Nequa', 'Plan']);
    expect(selected()).toBe('Nequaria');
    expect(texts('.hit-name mark')).toEqual(['Nequ', 'Nequ']);
    expect(texts('.state')).toEqual(['Im Ablauf']);
  });

  it('narrows to one type', async () => {
    await search('nequ');
    (element.querySelectorAll('.te-chip')[3] as HTMLElement).click();
    await settle();
    expect(texts('.hit-name')).toEqual(['Plan']);
    expect(selected()).toBe('Plan');
    // The type has no hits any more: everything is shown instead of nothing.
    await search('schwimmen');
    expect(texts('.hit-name')).toEqual(['Schwimmen']);
  });

  it('is worked with the keyboard: arrows wrap, Enter opens, Ctrl+Enter adds and stays', async () => {
    await search('nequ');
    await press('ArrowDown');
    expect(selected()).toBe('Tajura Nequa');
    expect(field().getAttribute('aria-activedescendant')).toBe('lookup-hit-1');
    await press('ArrowUp');
    await press('ArrowUp');
    expect(selected()).toBe('Plan');
    await press('Enter', { ctrlKey: true });
    expect(flow.add).toHaveBeenCalledOnceWith(jasmine.objectContaining({ type: 'note', id: 'n1' }));
    expect(lookup.current()).toBeNull();
    await press('Enter');
    expect(lookup.current()).toEqual({ type: 'note', id: 'n1', name: 'Plan' });
  });

  it('shows an entry with its trail, moves the focus along and comes back to the hits', async () => {
    await search('nequ');
    await press('Enter');
    lookup.open({ type: 'person', id: 'p1', name: 'alt' }, { extend: true });
    await settle();
    expect(element.querySelector('.trail')!.textContent!.replace(/\s+/g, ' ').trim()).toBe('3 Treffer›Nequaria›Tajura Nequa');
    expect(element.querySelector('ui-entity-view')).not.toBeNull();
    expect(document.activeElement).toBe(element.querySelector('[aria-label="Zurück"]'));
    (element.querySelector('.step') as HTMLElement).click();
    await settle();
    expect(field().value).toBe('nequ');
    expect(document.activeElement).toBe(field());
  });

  it('leaves the focus on the page when an entry is opened from there', async () => {
    field().blur();
    lookup.open({ type: 'place', id: 'l1', name: 'Nequaria' });
    await settle();
    expect(element.contains(document.activeElement)).toBeFalse();
  });

  it('offers the flow only for what it can hold and names one that is not on screen', async () => {
    lookup.open({ type: 'person', id: 'p1', name: 'x' });
    await settle();
    expect(element.querySelector('footer')!.textContent).toContain('Ablauf: Konvoi');
    expect(texts('footer .te-btn')).toEqual(['In den Ablauf', 'Seite öffnen']);
    lookup.open({ type: 'rule', id: 'r1', name: 'x' });
    await settle();
    expect(element.querySelector('app-rule-card')).not.toBeNull();
    expect(texts('footer .te-btn')).toEqual(['Seite öffnen']);
  });

  it('makes way for the page a plain click on "Seite öffnen" opens', async () => {
    const close = spyOn(TestBed.inject(PanelService), 'closeUnlessDocked');
    lookup.open({ type: 'person', id: 'p1', name: 'x' });
    await settle();
    const link = element.querySelector('footer a')!;
    link.addEventListener('click', event => event.preventDefault());
    link.dispatchEvent(new MouseEvent('click', { ctrlKey: true, bubbles: true, cancelable: true }));
    expect(close).not.toHaveBeenCalled();
    link.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('neither shows nor finds what of a person is hidden from the viewer', async () => {
    user$.next({ id: 'player', isGM: false });
    await search('nequ');
    expect(texts('.hit-name')).toEqual(['Nequaria', 'Plan']);
    await search('rätin');
    expect(element.querySelector('.hit')).toBeNull();
    await search('taj');
    expect(texts('.hit-name')).toEqual(['Tajura']);
  });
});
