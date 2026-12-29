import { firstValueFrom, of } from 'rxjs';
import type { Person } from '../../models/person';
import { PeopleService } from '../../services/people.service';
import { LiveSessionService } from '../../../core/services/live-session.service';
import { FlowTargetService } from '../../../flow/services/flow-target.service';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA, Pipe } from '@angular/core';

import { ListComponent } from './list.component';
import { UiAvatarComponent } from '../../../shared/ui/avatar/avatar.component';
import { IconComponent } from '../../../shared/icon/icon.component';
import { createComponentTestProviders } from '../../../testing/supabase-test-helpers';

@Pipe({ name: 'estimatedAge' })
class TestAgePipe {
  transform(): string { return 'ca. 30 Jahre'; }
}

describe('ListComponent', () => {
  let component: ListComponent;
  let fixture: ComponentFixture<ListComponent>;

  let addToFlow: jasmine.Spy;

  beforeEach(async () => {
    addToFlow = jasmine.createSpy('add').and.resolveTo();
    await TestBed.configureTestingModule({
      imports: [TestAgePipe, UiAvatarComponent, IconComponent],
      declarations: [ListComponent],
      providers: [
        ...createComponentTestProviders(),
        { provide: LiveSessionService, useValue: { live: () => null } },
        { provide: FlowTargetService, useValue: { add: addToFlow } },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    fixture = TestBed.createComponent(ListComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('adds to the session through the service that checks for duplicates', async () => {
    await component.addToFlow({ id: 'a', owner: component.auth.user.id, name: 'Alrik' } as Person);
    expect(addToFlow).toHaveBeenCalledWith({ type: 'person', id: 'a', name: 'Alrik' });
  });

  it('offers the three most frequent tags in descending order', async () => {
    const people = [
      { tags: ['Adel', 'Handel', 'Magie', 'Nequaner'] },
      { tags: ['Handel', 'Magie', 'Nequaner'] },
      { tags: ['Magie', 'Nequaner'] },
      { tags: ['Nequaner'] },
    ] as Person[];
    spyOn(TestBed.inject(PeopleService), 'getPeople').and.returnValue(of(people));
    const list = TestBed.createComponent(ListComponent).componentInstance;
    expect(await firstValueFrom(list.tags$)).toEqual(['Nequaner', 'Magie', 'Handel']);
  });

  it('keeps the name alone, orders card details and puts all tags in the footer', () => {
    component.showAsList = false;
    component.filteredPeople$ = of([{
      id: 'a', owner: component.auth.user.id, name: 'Alrik', pc: true, deathLegacy: 'gestern',
      title: 'Ritter', profession: 'Krieger', race: 'Mensch', birth: { day: 1, precision: 'day' },
      location: { name: 'Gareth' }, tags: ['Adel', 'Handel'],
    } as Person]);
    fixture.componentRef.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    const card: HTMLElement = fixture.nativeElement.querySelector('article');
    expect(card.querySelector('.details').textContent.trim()).toBe('AlrikRitterMenschca. 30 JahreGareth');
    expect(card.querySelector('app-icon[name="skull"]')?.getAttribute('aria-label')).toBe('Verstorben');
    const portrait = card.querySelector('ui-avatar').getBoundingClientRect();
    const link = card.querySelector('a').getBoundingClientRect();
    expect(portrait.top).toBe(link.top);
    expect(portrait.left).toBe(link.left);
    const skull = card.querySelector('.deceased').getBoundingClientRect();
    expect(skull.top).toBe(link.top);
    expect(skull.right).toBeCloseTo(link.right, 1);
    expect(Array.from(card.querySelectorAll('footer button'), tag => tag.textContent)).toEqual(['Adel', 'Handel']);
  });

  it('shows a square banner below the portrait only while banner access is granted', async () => {
    const user = component.auth.user;
    user.isGM = false;
    component.showAsList = false;
    const artwork = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="300" height="120"/>');
    component.filteredPeople$ = of([
      { id: 'a', owner: 'other', name: 'Alrik', banner: artwork },
      { id: 'b', owner: 'other', name: 'Berta' },
    ] as Person[]);
    const root: HTMLElement = fixture.nativeElement;
    const render = (allowed: boolean) => {
      user.viewBanner = allowed;
      fixture.componentRef.changeDetectorRef.markForCheck();
      fixture.detectChanges();
      return root.querySelectorAll<HTMLImageElement>('.banner');
    };
    expect(render(false).length).toBe(0);
    const banners = render(true);
    expect(banners.length).toBe(1);
    banners[0].loading = 'eager';
    await banners[0].decode();
    const portrait = root.querySelector('ui-avatar').getBoundingClientRect();
    const banner = banners[0].getBoundingClientRect();
    expect(banner.top).toBeGreaterThan(portrait.bottom);
    expect(banner.left).toBe(portrait.left);
    expect(banner.width).toBe(portrait.width);
    expect(banner.height).toBe(portrait.height);
    expect(getComputedStyle(banners[0]).borderWidth).toBe('0px');
    expect(render(false).length).toBe(0);
    component.showAsList = true;
    expect(render(true).length).toBe(0);
  });

  it('uses the card tags to set and clear the people filter', () => {
    spyOn(Storage.prototype, 'setItem');
    component.showAsList = false;
    component.filterText.next('');
    component.filteredPeople$ = of([{ id: 'a', name: 'Alrik', tags: ['Hoher Adel'] } as Person]);
    fixture.componentRef.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelector('.deceased')).toBeNull();
    const tag = root.querySelector<HTMLButtonElement>('.tags button');
    tag.click();
    fixture.detectChanges();
    expect(root.querySelector<HTMLInputElement>('input[type=search]').value).toBe('Hoher Adel');
    expect(tag.getAttribute('aria-pressed')).toBe('true');
    tag.click();
    expect(component.filterText.value).toBe('');
  });
});

describe('ListComponent dead filter', () => {
  let component: ListComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TestAgePipe],
      declarations: [ListComponent],
      providers: [
        ...createComponentTestProviders(),
        { provide: LiveSessionService, useValue: { live: () => null } },
        { provide: FlowTargetService, useValue: {} },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
    component = TestBed.createComponent(ListComponent).componentInstance;
  });

  const living = { id: 'a', name: 'Alrik', death: null, deathLegacy: null };
  const legacyDead = { id: 'b', name: 'Bosper', death: null, deathLegacy: 'Bald' };
  const dead = { id: 'c', name: 'Cora', death: { day: 3, precision: 'day' }, deathLegacy: null };

  it('hides people with only a legacy death text unless show-dead', () => {
    const filter = (component as any).filterPeopleByText.bind(component);
    expect(filter([[living, legacyDead, dead], '', false]).map((p: any) => p.id)).toEqual(['a']);
    expect(filter([[living, legacyDead, dead], '', true]).length).toBe(3);
  });
});

describe('ListComponent text filter', () => {
  let filter: (data: [any[], string, boolean]) => any[];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TestAgePipe],
      declarations: [ListComponent],
      providers: [
        ...createComponentTestProviders(),
        { provide: LiveSessionService, useValue: { live: () => null } },
        { provide: FlowTargetService, useValue: {} },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
    const component = TestBed.createComponent(ListComponent).componentInstance;
    filter = (component as any).filterPeopleByText.bind(component);
  });

  const alrik = { id: 'a', name: 'Alrik', title: 'Ritter', race: 'Mensch', culture: 'Mittelreich', tags: ['Adel'] };
  const bosper = { id: 'b', name: 'Bosper', title: null, race: 'Zwerg', culture: null, tags: ['Händler'] };
  const cora = { id: 'c', name: 'Cora', title: 'Baronin', race: 'Elf', culture: null, tags: ['Adel', 'Spionin'] };
  const ids = (text: string) => filter([[alrik, bosper, cora], text, true]).map((p) => p.id);

  it('still finds a single word in any field', () => {
    expect(ids('ritter')).toEqual(['a']);
    expect(ids('händ')).toEqual(['b']);
  });

  it('needs every word, each in any field', () => {
    expect(ids('adel elf')).toEqual(['c']);
  });

  it('offers alternatives with |', () => {
    expect(ids('zwerg | elf')).toEqual(['b', 'c']);
  });

  it('excludes people with a negated word', () => {
    expect(ids('adel -spionin')).toEqual(['a']);
  });
});
