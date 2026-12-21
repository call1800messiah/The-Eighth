import { ComponentFixture, TestBed } from '@angular/core/testing';

import { UiAvatarComponent } from './avatar.component';

describe('UiAvatarComponent', () => {
  let fixture: ComponentFixture<UiAvatarComponent>;
  const host = () => fixture.nativeElement as HTMLElement;

  function render(inputs: { name: string; imageUrl?: string | null; size?: 'sm' | 'lg' }) {
    fixture = TestBed.createComponent(UiAvatarComponent);
    for (const [key, value] of Object.entries(inputs)) {
      fixture.componentRef.setInput(key, value);
    }
    fixture.detectChanges();
  }

  it('shows the portrait with the name as its label', () => {
    render({ name: 'Katun Aranor', imageUrl: 'https://example.test/k.webp' });
    const img = host().querySelector('img')!;
    expect(img.getAttribute('src')).toBe('https://example.test/k.webp');
    expect(img.getAttribute('alt')).toBe('');
    expect(host().querySelector('.ui-avatar')!.getAttribute('title')).toBe('Katun Aranor');
    expect(host().querySelector('.ui-avatar')!.getAttribute('aria-label')).toBe('Katun Aranor');
  });

  it('shows the initials without a portrait', () => {
    render({ name: 'Katun Aranor' });
    expect(host().querySelector('img')).toBeNull();
    expect(host().textContent!.trim()).toBe('KA');
  });

  it('uses one initial for a single name', () => {
    render({ name: 'katun', imageUrl: null });
    expect(host().textContent!.trim()).toBe('K');
  });

  it('has a large size for pins', () => {
    render({ name: 'Katun', size: 'lg' });
    expect(host().querySelector('.ui-avatar')!.classList).toContain('ui-avatar--lg');
  });
});
