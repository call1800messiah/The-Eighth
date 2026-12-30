import { Injectable, inject, signal } from '@angular/core';
import { BehaviorSubject, Observable } from 'rxjs';
import { map } from 'rxjs/operators';

import type { Note } from '../models/note';
import { DataService } from '../../core/services/data.service';
import { UtilService } from '../../core/services/util.service';
import { RealtimeService } from '../../core/services/supabase-realtime.service';
import { InfoType } from '../../core/enums/info-type.enum';



@Injectable({
  providedIn: 'root'
})
export class NotesService {
  private data = inject(DataService);
  private realtime = inject(RealtimeService);

  static readonly collection = 'notes';
  private notes$: BehaviorSubject<Note[]>;
  private readonly notesLoaded = signal(false);
  /** They have arrived once; before, an empty list says nothing. */
  readonly loaded = this.notesLoaded.asReadonly();



  getNotes(): Observable<Note[]> {
    if (!this.notes$) {
      this.notes$ = new BehaviorSubject<Note[]>([]);
      this.realtime.watch<any>(
        'notes',
        undefined,
        'notes',
      ).pipe(
        map(NotesService.transformNotes),
        map(notes => notes.sort(UtilService.orderByTitle)),
      ).subscribe(notes => {
        this.notes$.next(notes);
        this.notesLoaded.set(true);
      });
    }
    return this.notes$;
  }


  /**
   * Which notes have images, in one watch: most have none, and asking for
   * the images of every note would be a search per card.
   */
  getNotesWithImages(): Observable<ReadonlySet<string>> {
    return this.realtime.watch<{ entity_id: string }>(
      'image_links',
      query => query.select('entity_id').eq('entity_type', 'note'),
      'image_links:notes',
    ).pipe(
      map(rows => new Set(rows.map(row => row.entity_id))),
    );
  }


  store(note: Partial<Note>, noteId?: string): Promise<{ success: boolean; id?: string }> {
    const cleaned: any = { ...note };
    delete cleaned.type; // InfoType.Note is a view-layer concept, not stored in the notes table
    return this.data.store(cleaned, NotesService.collection, noteId);
  }



  private static transformNotes(rows: any[]): Note[] {
    return rows.map(row => ({
      access: [],
      category: row.category,
      collection: NotesService.collection,
      content: row.content,
      created: row.created_at ? new Date(row.created_at) : null,
      id: row.id,
      modified: row.modified_at ? new Date(row.modified_at) : null,
      owner: row.owner_id,
      title: row.title,
      type: InfoType.Note,
    }));
  }
}
