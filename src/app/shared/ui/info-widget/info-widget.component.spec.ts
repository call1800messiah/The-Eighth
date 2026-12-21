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
});
