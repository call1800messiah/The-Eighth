import { NO_ERRORS_SCHEMA } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { UiTimelineComponent } from './timeline.component';
import { MarkdownComponent } from '../../components/markdown/markdown.component';

describe('UiTimelineComponent', () => {
  let fixture: ComponentFixture<UiTimelineComponent>;

  beforeEach(() => {
    // The Markdown component has its own spec; here only what the timeline hands it.
    TestBed.overrideComponent(UiTimelineComponent, {
      remove: { imports: [MarkdownComponent] },
      add: { schemas: [NO_ERRORS_SCHEMA] },
    });
    fixture = TestBed.createComponent(UiTimelineComponent);
    fixture.componentRef.setInput('entries', [
      { id: '3', date: '3. Peraine 1036 BF', text: 'Die **Flotte** sticht in See.' },
      { id: '2', date: 'Ingerimm 1036 BF', text: 'Werft in Nequaria.' },
      { id: '1', date: '1035 BF', text: 'Ankunft.' },
    ]);
    fixture.detectChanges();
  });

  it('lists every entry in the given order with its date', () => {
    const dates = Array.from(fixture.nativeElement.querySelectorAll('li time')).map((t: any) => t.textContent.trim());
    expect(dates).toEqual(['3. Peraine 1036 BF', 'Ingerimm 1036 BF', '1035 BF']);
  });

  it('renders each text as Markdown', () => {
    const texts = Array.from(fixture.nativeElement.querySelectorAll('app-markdown'));
    expect(texts.length).toBe(3);
  });

  it('has a pencil per entry only for who can edit', () => {
    expect(fixture.nativeElement.querySelector('button')).toBeNull();
    const edited: string[] = [];
    fixture.componentInstance.edit.subscribe(id => edited.push(id));
    fixture.componentRef.setInput('canEdit', true);
    fixture.detectChanges();
    fixture.nativeElement.querySelectorAll('button')[1].click();
    expect(edited).toEqual(['2']);
  });
});
