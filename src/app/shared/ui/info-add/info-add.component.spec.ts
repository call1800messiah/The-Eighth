import { ComponentFixture, TestBed } from '@angular/core/testing';

import { UiInfoAddComponent } from './info-add.component';
import { InfoType } from '../../../core/enums/info-type.enum';

describe('UiInfoAddComponent', () => {
  let fixture: ComponentFixture<UiInfoAddComponent>;
  const el = () => fixture.nativeElement as HTMLElement;

  beforeEach(() => {
    fixture = TestBed.createComponent(UiInfoAddComponent);
    fixture.componentRef.setInput('categories', [
      { type: InfoType.Appearance, label: 'Erscheinungsbild' },
      { type: InfoType.Background, label: 'Hintergrund' },
    ]);
    fixture.detectChanges();
  });

  it('lets the user pick the category of a new entry', () => {
    const picked: InfoType[] = [];
    fixture.componentInstance.pick.subscribe(t => picked.push(t));
    const open = el().querySelector('button') as HTMLButtonElement;
    expect(open.textContent).toContain('Eintrag hinzufügen');
    expect(el().querySelector('[role="menu"]')).toBeNull();
    open.click();
    fixture.detectChanges();
    const items = Array.from(el().querySelectorAll<HTMLButtonElement>('[role="menuitem"]'));
    expect(items.map(i => i.textContent!.trim())).toEqual(['Erscheinungsbild', 'Hintergrund']);
    items[1].click();
    fixture.detectChanges();
    expect(picked).toEqual([InfoType.Background]);
    expect(el().querySelector('[role="menu"]')).toBeNull();
  });
});
