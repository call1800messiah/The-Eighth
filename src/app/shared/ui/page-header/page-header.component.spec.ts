import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { UiPageHeaderComponent, PageCrumb, PageFact } from './page-header.component';

@Component({
  imports: [UiPageHeaderComponent],
  template: `
    <ui-page-header [title]="title" [imageUrl]="imageUrl()" [crumbs]="crumbs" [kind]="kind()" [facts]="facts">
      <button actions type="button" class="edit">Bearbeiten</button>
    </ui-page-header>
  `,
})
class HostComponent {
  title = 'Nequaria, die Älteste';
  imageUrl = signal<string | null>('https://example.test/n.webp');
  crumbs: PageCrumb[] = [
    { label: 'Myranor', link: '/places/m' },
    { label: 'Das Meer der schwimmenden Inseln', link: '/places/s' },
  ];
  kind = signal<{ label: string; variant: 'place' | 'quest' } | null>({ label: 'Stadt', variant: 'place' });
  facts: PageFact[] = [{ label: 'Einwohner', value: '12 000' }, { label: 'Enthält', value: '5 Orte' }];
}

describe('UiPageHeaderComponent', () => {
  let fixture: ComponentFixture<HostComponent>;
  const el = () => fixture.nativeElement as HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
  });

  it('shows the image with the name on it', () => {
    expect(el().querySelector('.ui-hero img')!.getAttribute('src')).toBe('https://example.test/n.webp');
    expect(el().querySelector('.ui-hero h1')!.textContent).toContain('Nequaria, die Älteste');
  });

  it('shows the path as links, in order', () => {
    const links = Array.from(el().querySelectorAll<HTMLAnchorElement>('.ui-crumbs a'));
    expect(links.map(a => a.textContent!.trim())).toEqual(['Myranor', 'Das Meer der schwimmenden Inseln']);
    expect(links[1].getAttribute('href')).toBe('/places/s');
    expect(el().querySelectorAll('.ui-crumbs__sep').length).toBe(1);
  });

  it('shows the kind and the projected actions', () => {
    expect(el().querySelector('.ui-kind')!.textContent!.trim()).toBe('Stadt');
    expect(el().querySelector('.ui-kind')!.classList).toContain('ui-kind--place');
    expect(el().querySelector('button.edit')).not.toBeNull();
  });

  it('lists the facts', () => {
    const pairs = Array.from(el().querySelectorAll('.ui-facts dt')).map(dt => `${dt.textContent!.trim()} ${dt.nextElementSibling!.textContent!.trim()}`);
    expect(pairs).toEqual(['Einwohner 12 000', 'Enthält 5 Orte']);
  });

  it('shows links in place of a value, and the value when there are none', () => {
    fixture = TestBed.createComponent(HostComponent);
    fixture.componentInstance.facts = [
      { label: 'Enthält', value: 'nichts', links: [{ label: 'Hafen', link: '/places/h' }, { label: 'Markt', link: '/places/k' }] },
      { label: 'Teil von', value: 'nichts', links: [] },
    ];
    fixture.detectChanges();
    const [contains, partOf] = Array.from(el().querySelectorAll('.ui-facts dd'));
    expect(contains.textContent!.replace(/\s+/g, ' ').trim()).toBe('Hafen, Markt');
    expect(contains.querySelector('a')!.getAttribute('href')).toBe('/places/h');
    expect(partOf.textContent!.trim()).toBe('nichts');
  });

  it('works without an image (quests)', () => {
    fixture.componentInstance.imageUrl.set(null);
    fixture.componentInstance.kind.set({ label: 'Hauptquest', variant: 'quest' });
    fixture.detectChanges();
    expect(el().querySelector('.ui-hero')).toBeNull();
    expect(el().querySelector('h1')!.textContent).toContain('Nequaria, die Älteste');
    expect(el().querySelector('.ui-kind')!.classList).toContain('ui-kind--quest');
  });
});
