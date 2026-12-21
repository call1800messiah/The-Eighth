import { ComponentFixture, TestBed } from '@angular/core/testing';

import { IconComponent } from './icon.component';
import { ICONS, IconName } from './icons';

describe('IconComponent', () => {
  let fixture: ComponentFixture<IconComponent>;

  const render = (name: IconName): SVGElement => {
    fixture.componentRef.setInput('name', name);
    fixture.detectChanges();
    return fixture.nativeElement.querySelector('svg');
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [IconComponent] }).compileComponents();
    fixture = TestBed.createComponent(IconComponent);
  });

  it('renders a stroke icon that screen readers skip', () => {
    const svg = render('users');
    expect(svg.getAttribute('stroke')).toBe('currentColor');
    expect(svg.getAttribute('fill')).toBe('none');
    expect(svg.getAttribute('aria-hidden')).toBe('true');
    expect(svg.getAttribute('viewBox')).toBe('0 0 24 24');
    expect(svg.children.length).toBeGreaterThan(0);
  });

  it('has drawing content for every icon', () => {
    for (const name of Object.keys(ICONS) as IconName[]) {
      expect(render(name).children.length).withContext(name).toBeGreaterThan(0);
    }
  });
});
