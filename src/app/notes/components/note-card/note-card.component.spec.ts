import { NO_ERRORS_SCHEMA } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { NoteCardComponent } from './note-card.component';

describe('NoteCardComponent', () => {
  let fixture: ComponentFixture<NoteCardComponent>;
  const show = (note: any, inputs: Record<string, unknown> = {}) => {
    fixture.componentRef.setInput('note', { id: 'n', title: '', content: '', ...note });
    for (const [name, value] of Object.entries(inputs)) fixture.componentRef.setInput(name, value);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  };

  beforeEach(() => {
    TestBed.configureTestingModule({ declarations: [NoteCardComponent], schemas: [NO_ERRORS_SCHEMA] });
    fixture = TestBed.createComponent(NoteCardComponent);
  });

  it('shows a Zitat as a quote with its text exactly as written', () => {
    const card = show({ category: 'Zitat', content: '„Hm …“\n- Tau' });
    expect(card.classList).toContain('quote');
    expect((card.querySelector('app-markdown') as any).text).toBe('„Hm …“\n- Tau');
  });

  it('shows other notes plainly, the pencil only to who may edit, images only where there are any', () => {
    const card = show({ title: 'Brief', category: 'Zitate' });
    expect(card.classList).not.toContain('quote');
    expect(card.querySelector('button, ui-image-widget')).toBeNull();
    show({ title: 'Brief' }, { canEdit: true, hasImages: true });
    expect(card.querySelector('button')!.getAttribute('aria-label')).toBe('Brief bearbeiten');
    expect(card.querySelector('ui-image-widget')).not.toBeNull();
  });
});
