import { Component, NO_ERRORS_SCHEMA, forwardRef, input } from '@angular/core';
import { NG_VALUE_ACCESSOR } from '@angular/forms';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BehaviorSubject } from 'rxjs';

import { UiInfoWidgetComponent } from './info-widget.component';
import { DataService } from '../../../core/services/data.service';
import { AuthService } from '../../../core/services/auth.service';
import { MarkdownComponent } from '../../components/markdown/markdown.component';
import { RichTextEditorComponent } from '../../components/rich-text-editor/rich-text-editor.component';
import { UiAccessComponent } from '../access/access.component';
import { InfoType } from '../../../core/enums/info-type.enum';
import type { Info } from '../../models/info';
import { withViewport } from '../../../testing/viewport';

/** Stands in for the rich-text editor (it has its own spec). */
@Component({
  selector: 'app-rich-text-editor',
  template: '',
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => EditorStubComponent), multi: true }],
})
class EditorStubComponent {
  readonly inputId = input('');
  writeValue(): void {}
  registerOnChange(): void {}
  registerOnTouched(): void {}
}

describe('UiInfoWidgetComponent', () => {
  let fixture: ComponentFixture<UiInfoWidgetComponent>;
  let data: { storeInfo: jasmine.Spy; deleteInfo: jasmine.Spy };
  const el = () => fixture.nativeElement as HTMLElement;
  const info = (id: string, content: string): Info =>
    ({ id, content, type: InfoType.Appearance, collection: 'people', owner: 'u1', access: [], created: new Date(), modified: new Date() });

  function render(infos: Info[], inputs: Record<string, unknown> = {}) {
    data = {
      storeInfo: jasmine.createSpy('storeInfo').and.resolveTo({ success: true, id: 'new-id' }),
      deleteInfo: jasmine.createSpy('deleteInfo').and.resolveTo(true),
    };
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        { provide: DataService, useValue: data },
        { provide: AuthService, useValue: { user$: new BehaviorSubject({ id: 'u1', isGM: false }) } },
      ],
    });
    // The editor, Markdown and access indicator have their own specs.
    TestBed.overrideComponent(UiInfoWidgetComponent, {
      remove: { imports: [MarkdownComponent, RichTextEditorComponent, UiAccessComponent] },
      add: { imports: [EditorStubComponent], schemas: [NO_ERRORS_SCHEMA] },
    });
    fixture = TestBed.createComponent(UiInfoWidgetComponent);
    const all = { title: 'Erscheinungsbild', infos, collection: 'people', parentId: 'p1', type: InfoType.Appearance,
      canEdit: () => true, ...inputs };
    for (const [key, value] of Object.entries(all)) {
      fixture.componentRef.setInput(key, value);
    }
    fixture.detectChanges();
  }

  const entries = () => Array.from(el().querySelectorAll<HTMLElement>('.ui-entry'));
  const button = (label: string) => Array.from(el().querySelectorAll<HTMLButtonElement>('button'))
    .find(b => b.textContent!.trim() === label || b.getAttribute('aria-label') === label)!;
  const widget = () => fixture.componentInstance;

  it('shows every entry in full with its own access indicator', () => {
    render([info('a', 'Groß'), info('b', 'Narbe am Kinn')]);
    expect(el().querySelector('h2')!.textContent).toContain('Erscheinungsbild');
    expect(entries().length).toBe(2);
    expect(entries()[0].querySelector('app-markdown')).not.toBeNull();
    expect(entries()[0].querySelector('ui-access')).not.toBeNull();
  });

  for (const [width, phone] of [[390, true], [1200, false]] as const) {
    it(`${phone ? 'floats the access indicator into the text' : 'keeps the access indicator beside the text'} at ${width}px`, () => {
      render([info('a', 'Eine lange Narbe zieht sich über das Kinn bis zum linken Ohr, fast verdeckt vom Bart.')]);
      withViewport(width, doc => {
        const section = el().cloneNode(true) as HTMLElement;
        doc.body.append(section);
        // The indicator is stubbed here; give it its real size.
        section.querySelectorAll<HTMLElement>('ui-access').forEach(access => {
          access.style.display = 'block';
          access.style.width = access.style.height = '28px';
        });
        const rect = (selector: string) => section.querySelector(selector)!.getBoundingClientRect();
        const entry = rect('.ui-entry');
        const access = rect('.ui-entry > ui-access');
        const text = rect('.ui-entry__text');
        expect(access.right).toBeCloseTo(entry.right, 0);
        expect(access.top).toBeCloseTo(entry.top + parseFloat(getComputedStyle(section.querySelector('.ui-entry')!).paddingTop), 0);
        // On phones the text runs under the indicator, so no column is kept free for it.
        expect(text.right > access.left).toBe(phone);
      });
    });
  }

  it('edits an entry in place and saves it', async () => {
    render([info('a', 'Groß')]);
    (entries()[0].querySelector('.ui-entry__text') as HTMLElement).click();
    fixture.detectChanges();
    expect(entries()[0].querySelector('app-rich-text-editor')).not.toBeNull();
    expect(widget().draft.value).toBe('Groß');
    widget().draft.setValue('Sehr groß');
    button('Speichern').click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(data.storeInfo).toHaveBeenCalledWith({ content: 'Sehr groß', type: InfoType.Appearance }, 'people', 'p1', 'a');
    expect(el().querySelector('app-rich-text-editor')).toBeNull();
  });

  it('restores the entry on Abbrechen', () => {
    render([info('a', 'Groß')]);
    (entries()[0].querySelector('.ui-entry__text') as HTMLElement).click();
    fixture.detectChanges();
    widget().draft.setValue('anders');
    button('Abbrechen').click();
    fixture.detectChanges();
    expect(el().querySelector('app-rich-text-editor')).toBeNull();
    expect(data.storeInfo).not.toHaveBeenCalled();
  });

  it('does not throw away an entry being edited when another is tapped', () => {
    render([info('a', 'Groß'), info('b', 'Narbe')]);
    (entries()[0].querySelector('.ui-entry__text') as HTMLElement).click();
    fixture.detectChanges();
    widget().draft.setValue('halb getippt');
    (entries()[1].querySelector('.ui-entry__text') as HTMLElement).click();
    fixture.detectChanges();
    expect(entries()[0].querySelector('app-rich-text-editor')).not.toBeNull();
    expect(entries()[1].querySelector('app-rich-text-editor')).toBeNull();
    expect(widget().draft.value).toBe('halb getippt');
  });

  it('does not edit an entry the viewer may not change', () => {
    render([info('a', 'Groß')], { canEdit: () => false });
    (entries()[0].querySelector('.ui-entry__text') as HTMLElement).click();
    fixture.detectChanges();
    expect(el().querySelector('app-rich-text-editor')).toBeNull();
  });

  it('adds an entry of its category, owned by the viewer', async () => {
    render([info('a', 'Groß')], { canAdd: true });
    button('Eintrag hinzufügen').click();
    fixture.detectChanges();
    widget().draft.setValue('Neu');
    button('Speichern').click();
    await fixture.whenStable();
    expect(data.storeInfo).toHaveBeenCalledWith({ content: 'Neu', type: InfoType.Appearance, owner: 'u1' }, 'people', 'p1', undefined);
  });

  it('is invisible when empty, until an entry is being added', () => {
    render([], { canAdd: true });
    expect(el().querySelector('.ui-widget')).toBeNull();
    widget().add();
    fixture.detectChanges();
    expect(el().querySelector('.ui-widget')).not.toBeNull();
    expect(el().querySelector('app-rich-text-editor')).not.toBeNull();
  });

  it('says when saving was refused', async () => {
    render([info('a', 'Groß')]);
    data.storeInfo.and.resolveTo({ success: false });
    (entries()[0].querySelector('.ui-entry__text') as HTMLElement).click();
    fixture.detectChanges();
    button('Speichern').click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el().querySelector('.te-error')!.textContent).toContain('nicht gespeichert');
    expect(el().querySelector('app-rich-text-editor')).not.toBeNull();
  });

  it('deletes an entry after a second confirming click', async () => {
    render([info('a', 'Groß')]);
    (entries()[0].querySelector('.ui-entry__text') as HTMLElement).click();
    fixture.detectChanges();
    button('Löschen').click();
    fixture.detectChanges();
    expect(data.deleteInfo).not.toHaveBeenCalled();
    button('Wirklich löschen').click();
    await fixture.whenStable();
    expect(data.deleteInfo).toHaveBeenCalledWith('a');
  });

  it('opens an entry from the keyboard, only when it may be changed', () => {
    render([info('a', 'Groß')]);
    const text = entries()[0].querySelector('.ui-entry__text') as HTMLElement;
    expect(text.getAttribute('role')).toBe('button');
    expect(text.tabIndex).toBe(0);
    const link = text.appendChild(document.createElement('a'));
    const onLink = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    link.dispatchEvent(onLink);
    fixture.detectChanges();
    expect(onLink.defaultPrevented).toBeFalse();
    expect(el().querySelector('app-rich-text-editor')).toBeNull();
    text.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    fixture.detectChanges();
    expect(el().querySelector('app-rich-text-editor')).not.toBeNull();

    render([info('a', 'Groß')], { canEdit: () => false });
    const locked = entries()[0].querySelector('.ui-entry__text') as HTMLElement;
    expect(locked.hasAttribute('role')).toBeFalse();
    expect(locked.hasAttribute('tabindex')).toBeFalse();
  });

  it('keeps Abbrechen and Löschen disabled while saving', async () => {
    render([info('a', 'Groß')]);
    let finish!: (value: { success: boolean }) => void;
    data.storeInfo.and.returnValue(new Promise(resolve => finish = resolve));
    (entries()[0].querySelector('.ui-entry__text') as HTMLElement).click();
    fixture.detectChanges();
    button('Speichern').click();
    fixture.detectChanges();
    expect(button('Abbrechen').disabled).toBeTrue();
    expect(button('Löschen').disabled).toBeTrue();
    finish({ success: true });
    await fixture.whenStable();
  });

  it('cannot switch entries while a save runs, so the save closes its own entry', async () => {
    render([info('a', 'Groß'), info('b', 'Narbe')]);
    let finish!: (value: { success: boolean }) => void;
    data.storeInfo.and.returnValue(new Promise(resolve => finish = resolve));
    widget().edit(info('a', 'Groß'));
    const saving = widget().save();
    widget().cancel();
    widget().edit(info('b', 'Narbe'));
    fixture.detectChanges();
    expect(entries()[0].querySelector('app-rich-text-editor')).not.toBeNull();
    finish({ success: true });
    await saving;
    fixture.detectChanges();
    expect(el().querySelector('app-rich-text-editor')).toBeNull();
  });

  it('deletes only once on a double confirming click', async () => {
    render([info('a', 'Groß')]);
    let finish!: (value: boolean) => void;
    data.deleteInfo.and.returnValue(new Promise(resolve => finish = resolve));
    widget().edit(info('a', 'Groß'));
    void widget().remove();
    void widget().remove();
    void widget().remove();
    finish(true);
    await fixture.whenStable();
    expect(data.deleteInfo).toHaveBeenCalledTimes(1);
  });

  it('lets go of an entry that disappeared while it was open', () => {
    render([info('a', 'Groß'), info('b', 'Narbe')]);
    widget().edit(info('a', 'Groß'));
    fixture.componentRef.setInput('infos', [info('b', 'Narbe')]);
    fixture.detectChanges();
    widget().edit(info('b', 'Narbe'));
    fixture.detectChanges();
    expect(entries()[0].querySelector('app-rich-text-editor')).not.toBeNull();
  });
});
