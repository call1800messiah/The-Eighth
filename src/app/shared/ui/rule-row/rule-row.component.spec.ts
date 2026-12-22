import { ComponentFixture, TestBed } from '@angular/core/testing';

import { RuleRowView, UiRuleRowComponent } from './rule-row.component';

describe('UiRuleRowComponent', () => {
  let fixture: ComponentFixture<UiRuleRowComponent>;
  const el = () => fixture.nativeElement as HTMLElement;
  const button = (label: string) => el().querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);

  function render(rule: RuleRowView, inputs: Record<string, unknown> = {}) {
    fixture = TestBed.createComponent(UiRuleRowComponent);
    fixture.componentRef.setInput('rule', rule);
    for (const [key, value] of Object.entries(inputs)) {
      fixture.componentRef.setInput(key, value);
    }
    fixture.detectChanges();
  }

  const mechanik: RuleRowView = { id: 'r1', name: 'Mechanik', kind: 'check', check: 'KL|KL|FF', value: 23 };

  it('shows a check row: pin, name, check, value button, info', () => {
    render(mechanik);
    expect(el().querySelector('.te-rule__name')!.textContent).toContain('Mechanik');
    expect(el().querySelector('.te-rule__check')!.textContent).toBe('KL|KL|FF');
    expect(button('Mechanik würfeln, Wert 23')).not.toBeNull();
    expect(getComputedStyle(el().querySelector('.te-rule__check')!).fontFamily).toContain('monospace');
    expect(button('Mechanik anheften')!.getAttribute('aria-pressed')).toBe('false');
    expect(button('Regel zu Mechanik')).not.toBeNull();
  });

  it('emits roll, the new pin state and info', () => {
    render(mechanik, { pinned: true });
    const events: string[] = [];
    fixture.componentInstance.roll.subscribe(() => events.push('roll'));
    fixture.componentInstance.pin.subscribe(state => events.push(`pin ${state}`));
    fixture.componentInstance.info.subscribe(() => events.push('info'));
    expect(button('Mechanik anheften')!.getAttribute('aria-pressed')).toBe('true');
    button('Mechanik würfeln, Wert 23')!.click();
    button('Mechanik anheften')!.click();
    button('Regel zu Mechanik')!.click();
    expect(events).toEqual(['roll', 'pin false', 'info']);
  });

  it('hides the pin when the row may not be pinned', () => {
    render(mechanik, { canPin: false });
    expect(button('Mechanik anheften')).toBeNull();
  });

  it('shows a value of 0 like any other', () => {
    render({ ...mechanik, value: 0 });
    expect(button('Mechanik würfeln, Wert 0')!.textContent!.trim()).toBe('0');
  });

  it('shows a combat technique with its BE and a value that does not roll', () => {
    render({ id: 'r2', name: 'Dolche', kind: 'technique', check: 'BE-1', value: 2 });
    expect(el().querySelector('.te-rule__check')!.textContent).toBe('BE-1');
    expect(getComputedStyle(el().querySelector('.te-rule__check')!).fontFamily).not.toContain('monospace');
    expect(el().querySelector('.ui-rule__value')!.textContent!.trim()).toBe('2');
    expect(el().querySelector('.te-value')).toBeNull();
    expect(button('Dolche anheften')).toBeNull();
  });

  it('shows a plain row: name, level bold, details muted, info', () => {
    render({ id: 'r3', name: 'Kulturkunde', kind: 'plain', level: '2', details: 'Nequarianer' });
    expect(el().querySelector('.te-rule')!.classList).toContain('te-rule--plain');
    expect(el().querySelector('.te-rule__level')!.textContent).toBe('2');
    expect(el().querySelector('.te-rule__detail')!.textContent).toContain('· Nequarianer');
    expect(button('Regel zu Kulturkunde')).not.toBeNull();
    expect(el().querySelector('.te-value')).toBeNull();
  });

  function withViewport(width: number, check: (doc: Document) => void) {
    // Media queries follow the viewport, so a narrow parent alone would test desktop styles.
    const frame = document.createElement('iframe');
    frame.width = String(width);
    document.body.append(frame);
    try {
      const doc = frame.contentDocument!;
      const style = doc.createElement('style');
      style.textContent = Array.from(document.styleSheets)
        .filter(sheet => !sheet.href || new URL(sheet.href).origin === location.origin)
        .flatMap(sheet => Array.from(sheet.cssRules, rule => rule.cssText)).join('\n');
      doc.head.append(style);
      check(doc);
    } finally {
      frame.remove();
    }
  }

  for (const width of [390, 900, 1280]) {
    it(`aligns skill names and value centres with and without checks at ${width}px`, () => {
      render(mechanik);
      withViewport(width, doc => {
        const check = el().cloneNode(true) as HTMLElement;
        doc.body.append(check);
        const name = check.querySelector('.te-rule__name')!.getBoundingClientRect();
        const button = check.querySelector('.te-value')!.getBoundingClientRect();
        for (const kind of ['technique', 'value']) {
          fixture.componentRef.setInput('rule', { id: 's', name: 'Talent', kind, value: 9, check: kind === 'technique' ? 'BE-1' : '' });
          fixture.detectChanges();
          const row = el().cloneNode(true) as HTMLElement;
          doc.body.append(row);
          const value = row.querySelector('.ui-rule__value')!.getBoundingClientRect();
          expect(row.querySelector('.te-rule__name')!.getBoundingClientRect().left).toBe(name.left);
          expect(value.left + value.width / 2).toBeCloseTo(button.left + button.width / 2, 1);
        }
      });
    });
  }

  it('keeps the pin, roll and info targets separate and finger-sized on phones', () => {
    render({ ...mechanik, name: 'Körperbeherrschung' });
    withViewport(390, doc => {
      const row = el().cloneNode(true) as HTMLElement;
      doc.body.append(row);
      const buttons = Array.from(row.querySelectorAll('button'), button => button.getBoundingClientRect());
      expect(buttons.length).toBe(3);
      for (const [index, rect] of buttons.entries()) {
        expect(rect.width).toBeGreaterThanOrEqual(40);
        expect(rect.height).toBeGreaterThanOrEqual(40);
        if (index) expect(rect.left).toBeGreaterThanOrEqual(buttons[index - 1].right);
      }
      expect(row.scrollWidth).toBeLessThanOrEqual(row.clientWidth);
    });
  });

  it('breaks a long name inside its column instead of running into the check', () => {
    render({ ...mechanik, name: 'Körperbeherrschung' });
    const name = el().querySelector('.te-rule__name') as HTMLElement;
    expect(getComputedStyle(name).overflowWrap).toBe('anywhere');
    expect(getComputedStyle(name).hyphens).toBe('auto');
  });
});
