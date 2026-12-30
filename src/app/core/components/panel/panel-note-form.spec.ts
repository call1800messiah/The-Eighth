import { NO_ERRORS_SCHEMA } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ReactiveFormsModule } from '@angular/forms';
import { FontAwesomeModule } from '@fortawesome/angular-fontawesome';
import { BehaviorSubject, of } from 'rxjs';

import { PanelComponent } from './panel.component';
import { PanelService } from '../../services/panel.service';
import { PopoverService } from '../../services/popover.service';
import { AuthService } from '../../services/auth.service';
import { DataService } from '../../services/data.service';
import { MentionService } from '../../services/mention.service';
import { SpotifyService } from '../../services/spotify/spotify.service';
import { NotesService } from '../../../notes/services/notes.service';
import { EditNoteComponent } from '../../../notes/components/edit-note/edit-note.component';
import { RichTextEditorComponent } from '../../../shared/components/rich-text-editor/rich-text-editor.component';

// The real note form inside the panel, as the notes page opens it.
describe('PanelComponent with the note form', () => {
  let fixture: ComponentFixture<PanelComponent>;
  let element: HTMLElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ReactiveFormsModule, FontAwesomeModule, RichTextEditorComponent],
      declarations: [PanelComponent, EditNoteComponent],
      schemas: [NO_ERRORS_SCHEMA],
      providers: [
        { provide: AuthService, useValue: { user$: new BehaviorSubject<any>({ id: 'u1', isGM: false }) } },
        { provide: DataService, useValue: { delete: () => Promise.resolve(true) } },
        { provide: NotesService, useValue: { getNotes: () => of([]), store: () => Promise.resolve({ success: true }) } },
        { provide: MentionService, useValue: { getTargets: () => of([]), search: () => [] } },
        { provide: SpotifyService, useValue: { lookup: () => Promise.resolve(null) } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(PanelComponent);
    element = fixture.nativeElement;
    fixture.detectChanges();
  });

  async function open() {
    const created = spyOn(EditNoteComponent.prototype, 'ngOnInit').and.callThrough();
    TestBed.inject(PopoverService).showPopover('Notiz bearbeiten', EditNoteComponent,
      { id: 'n1', title: 'Hafen', category: 'Orte', content: 'Am **Kai**.', owner: 'u1' });
    fixture.detectChanges();
    await fixture.whenStable();
    const form = fixture.debugElement.query(el => el.componentInstance instanceof EditNoteComponent)?.componentInstance as EditNoteComponent;
    const editor = fixture.debugElement.query(el => el.componentInstance instanceof RichTextEditorComponent)?.componentInstance as RichTextEditorComponent;
    await editor?.ready;
    fixture.detectChanges();
    return { created, form, editor };
  }

  it('creates the form once', async () => {
    const { created } = await open();
    expect(created).toHaveBeenCalledTimes(1);
  });

  it('prefills the form with the note', async () => {
    const { form } = await open();
    expect(form.noteForm.value).toEqual({ title: 'Hafen', category: 'Orte', content: 'Am **Kai**.' });
    expect((element.querySelector('[formcontrolname="title"]') as HTMLInputElement).value).toBe('Hafen');
  });

  it('shows the content editor with the note text', async () => {
    await open();
    expect(element.querySelector('.rich-text-content')?.textContent).toContain('Am Kai.');
  });

  it('keeps the same form while the user types (validity changes)', async () => {
    const { created, form } = await open();
    form.noteForm.patchValue({ content: '' });
    TestBed.tick();
    fixture.detectChanges();
    form.noteForm.patchValue({ content: 'Neu' });
    TestBed.tick();
    fixture.detectChanges();
    expect(created).toHaveBeenCalledTimes(1);
    const current = fixture.debugElement.query(el => el.componentInstance instanceof EditNoteComponent).componentInstance;
    expect(current).toBe(form);
  });
});
