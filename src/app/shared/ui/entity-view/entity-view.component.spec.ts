import { CommonModule, registerLocaleData } from '@angular/common';
import { Component, NO_ERRORS_SCHEMA, input, signal } from '@angular/core';
import { ReactiveFormsModule } from '@angular/forms';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import localeDe from '@angular/common/locales/de';
import { BehaviorSubject, of } from 'rxjs';

import { UiEntityViewComponent } from './entity-view.component';
import { UiInfoWidgetComponent } from '../info-widget/info-widget.component';
import { SharedModule } from '../../shared.module';
import { EntityLinkDirective } from '../../directives/entity-link.directive';
import { AuthService } from '../../../core/services/auth.service';
import { DataService } from '../../../core/services/data.service';
import { LookupService } from '../../../core/services/lookup.service';
import { InfoType } from '../../../core/enums/info-type.enum';
import { EnemyService } from '../../../enemies/services/enemy.service';
import { NotesService } from '../../../notes/services/notes.service';
import { PeopleService } from '../../../people/services/people.service';
import { PlaceService } from '../../../places/services/place.service';
import { QuestsService } from '../../../quests/services/quests.service';

registerLocaleData(localeDe, 'de');

@Component({ selector: 'ui-info-widget', template: '{{ title() }}:{{ infos().length }}' , providers: [{ provide: UiInfoWidgetComponent, useExisting: InfoWidgetStubComponent }] })
class InfoWidgetStubComponent {
  readonly title = input('');
  readonly infos = input<any[]>([]);
  readonly type = input<InfoType>();
  readonly collection = input('');
  readonly parentId = input('');
  readonly canAdd = input(false);
  readonly canEdit = input<(info: any) => boolean>();
  readonly isEditing = signal(false);
}

describe('UiEntityViewComponent', () => {
  let fixture: ComponentFixture<UiEntityViewComponent>;
  let element: HTMLElement;
  let user$: BehaviorSubject<any>;
  let people$: BehaviorSubject<any[]>;
  let data: { getInfos: jasmine.Spy };
  let notes: { getNotes: () => unknown; store: jasmine.Spy };
  let lookup: { open: jasmine.Spy };
  const infos = new Map([[InfoType.Character, [{ id: 'i', owner: 'player' }]]]);

  async function render(inputs: Record<string, unknown>) {
    fixture = TestBed.createComponent(UiEntityViewComponent);
    element = fixture.nativeElement;
    for (const [key, value] of Object.entries(inputs)) fixture.componentRef.setInput(key, value);
    await settle();
  }
  async function settle() {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }
  const text = () => element.textContent!.replace(/\s+/g, ' ');
  const widget = () => fixture.debugElement.query(el => el.componentInstance instanceof InfoWidgetStubComponent && el.componentInstance.infos().length > 0)
    ?.componentInstance as InfoWidgetStubComponent;

  beforeEach(() => {
    user$ = new BehaviorSubject<any>({ id: 'player', isGM: false });
    people$ = new BehaviorSubject<any[]>([{
      id: 'p1', name: 'Alrik von Gareth', owner: 'gm', title: 'Baron', profession: 'Krieger', race: 'Mensch',
      location: { id: 'l1', name: 'Gareth' }, relatives: { children: [{ id: 'p2', name: 'Berta von Gareth', owner: 'gm' }] },
    }]);
    data = { getInfos: jasmine.createSpy('getInfos').and.returnValue(of(infos)) };
    notes = {
      getNotes: () => of([{ id: 'n1', title: 'Plan', category: 'Idee', content: 'Text', owner: 'player' }]),
      store: jasmine.createSpy('store').and.resolveTo({ success: true }),
    };
    lookup = { open: jasmine.createSpy('open') };
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: { user$ } },
        { provide: DataService, useValue: data },
        { provide: PeopleService, useValue: { getPeople: () => people$ } },
        { provide: PlaceService, useValue: { getPlaces: () => of([{ id: 'l1', name: 'Gareth', type: 'city', parent: { id: 'l2', name: 'Mittelreich' }, inhabitants: '200000' }]) } },
        { provide: QuestsService, useValue: { getQuests: () => of([{ id: 'q1', name: 'Schatz', type: 'main', description: 'Suche', completed: true, subQuests: [{ id: 'q2', name: 'Karte' }] }]) } },
        { provide: NotesService, useValue: notes },
        { provide: EnemyService, useValue: { schema$: of({ fields: [] }), getEnemyById: () => of(null) } },
        { provide: LookupService, useValue: lookup },
      ],
    });
    // Its parts have their own specs.
    TestBed.overrideComponent(UiEntityViewComponent, {
      remove: { imports: [SharedModule] },
      add: { imports: [CommonModule, ReactiveFormsModule, EntityLinkDirective, InfoWidgetStubComponent], schemas: [NO_ERRORS_SCHEMA] },
    });
  });

  it('hides from a player what the person page hides', async () => {
    await render({ type: 'person', entityId: 'p1', showName: true });
    expect(element.querySelector('.name')!.textContent).toBe('Alrik');
    expect(text()).toContain('Krieger');
    for (const hidden of ['von Gareth', 'Baron', 'Gareth', 'Berta', 'Kinder']) {
      expect(text()).withContext(hidden).not.toContain(hidden);
    }
    user$.next({ id: 'player', isGM: false, viewTitle: true, viewLocation: true, viewAncestry: true });
    await settle();
    for (const shown of ['Baron', 'Gareth', 'Kinder', 'Berta']) expect(text()).toContain(shown);
    expect(text()).not.toContain('Berta von');
    user$.next({ id: 'gm', isGM: true });
    await settle();
    expect(text()).toContain('Berta von Gareth');
  });

  it('tells a missing entry from one that is still loading', async () => {
    people$.next([]);
    await render({ type: 'person', entityId: 'gone' });
    expect(text()).toContain('Lädt');
    people$.next([{ id: 'p9', name: 'X', relatives: {} }]);
    await settle();
    expect(text()).toContain('gelöscht oder ist nicht für dich freigegeben');
  });

  it('opens related entries in the panel, and leaves Ctrl+click to the browser', async () => {
    await render({ type: 'place', entityId: 'l1' });
    const link = element.querySelector<HTMLAnchorElement>('a')!;
    expect(link.getAttribute('href')).toBe('/places/l2');
    link.click();
    expect(lookup.open).toHaveBeenCalledOnceWith({ type: 'place', id: 'l2', name: 'Mittelreich' }, { extend: false });
    link.addEventListener('click', event => {
      expect(event.defaultPrevented).toBeFalse();
      event.preventDefault();
    });
    link.dispatchEvent(new MouseEvent('click', { ctrlKey: true, bubbles: true, cancelable: true }));
    expect(lookup.open).toHaveBeenCalledTimes(1);
  });

  it('shows a quest with its state and sub-quests', async () => {
    await render({ type: 'quest', entityId: 'q1' });
    for (const shown of ['Hauptqueste', 'Abgeschlossen', 'Teilabenteuer', 'Karte']) expect(text()).toContain(shown);
  });

  it('uses the entries it is given and opens no watch of its own', async () => {
    await render({ type: 'person', entityId: 'p1', infos: null });
    expect(data.getInfos).not.toHaveBeenCalled();
    expect(widget()).toBeUndefined();
    fixture.componentRef.setInput('infos', infos);
    await settle();
    expect(widget().infos().length).toBe(1);
    expect(data.getInfos).not.toHaveBeenCalled();
  });

  it('watches the entries itself otherwise', async () => {
    await render({ type: 'person', entityId: 'p1' });
    expect(data.getInfos).toHaveBeenCalledOnceWith('p1', 'people');
    expect(widget().infos().length).toBe(1);
  });

  it('is read-only unless editable, and then only for the entry\'s owner and GMs', async () => {
    await render({ type: 'person', entityId: 'p1' });
    expect(widget().canAdd()).toBeFalse();
    expect(widget().canEdit()!({ owner: 'player' })).toBeFalse();
    expect(element.querySelector('ui-info-add')).toBeNull();
    fixture.componentRef.setInput('editable', true);
    await settle();
    expect(widget().canAdd()).toBeTrue();
    expect(widget().canEdit()!({ owner: 'player' })).toBeTrue();
    expect(widget().canEdit()!({ owner: 'other' })).toBeFalse();
    expect(element.querySelector('ui-info-add')).not.toBeNull();
  });

  it('keeps an open entry editor when the person goes', async () => {
    await render({ type: 'person', entityId: 'p1', editable: true, infos });
    const open = widget();
    open.isEditing.set(true);
    people$.next([{ id: 'p9', name: 'X', relatives: {} }]);
    await settle();
    expect(widget()).toBe(open);
    open.isEditing.set(false);
    await settle();
    expect(widget()).toBeUndefined();
  });

  it('edits a note in place and reports that it does', async () => {
    await render({ type: 'note', entityId: 'n1' });
    expect(element.querySelector('[aria-label="Notiz bearbeiten"]')).toBeNull();
    fixture.componentRef.setInput('editable', true);
    await settle();
    element.querySelector<HTMLElement>('[aria-label="Notiz bearbeiten"]')!.click();
    expect(fixture.componentInstance.editing()).toBeTrue();
    fixture.componentInstance.noteForm.controls.content.setValue('Neu');
    notes.store.and.resolveTo({ success: false });
    await fixture.componentInstance.saveNote();
    expect(fixture.componentInstance.editing()).toBeTrue();
    notes.store.and.resolveTo({ success: true });
    await fixture.componentInstance.saveNote();
    expect(notes.store).toHaveBeenCalledWith({ title: 'Plan', category: 'Idee', content: 'Neu' }, 'n1');
    expect(fixture.componentInstance.editing()).toBeFalse();
  });
});
