import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NgTemplateOutlet } from '@angular/common';
import { FormControl, ReactiveFormsModule } from '@angular/forms';

import { IconComponent } from '../../icon/icon.component';
import { MarkdownComponent } from '../../components/markdown/markdown.component';
import { RichTextEditorComponent } from '../../components/rich-text-editor/rich-text-editor.component';
import { UiAccessComponent } from '../access/access.component';
import { AuthService } from '../../../core/services/auth.service';
import { DataService } from '../../../core/services/data.service';
import type { InfoType } from '../../../core/enums/info-type.enum';
import type { Info } from '../../models/info';

/** The entry being edited: an info's id, or 'new' for an entry being added. */
type Editing = string | 'new' | null;

/**
 * One info category (Erscheinungsbild, Charakter, …): every entry in full,
 * each with its own access, edited in place. Empty, it is invisible unless an
 * entry is being added. docs/design/components/InfoWidget.
 */
@Component({
  selector: 'ui-info-widget',
  imports: [IconComponent, MarkdownComponent, NgTemplateOutlet, ReactiveFormsModule, RichTextEditorComponent, UiAccessComponent],
  templateUrl: './info-widget.component.html',
  styleUrl: './info-widget.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UiInfoWidgetComponent {
  private readonly data = inject(DataService);
  private readonly user = toSignal(inject(AuthService).user$, { initialValue: null });

  readonly title = input.required<string>();
  readonly infos = input.required<Info[]>();
  /** Where the entries hang: the parent's collection and id (as the old edit form). */
  readonly collection = input.required<string>();
  readonly parentId = input.required<string>();
  readonly type = input.required<InfoType>();
  readonly canAdd = input(false);
  readonly canEdit = input<(info: Info) => boolean>(() => false);

  protected readonly editing = signal<Editing>(null);
  /** An entry is open in the editor; whoever hides the widget would drop its text. */
  readonly isEditing = computed(() => this.editing() !== null);
  protected readonly confirmDelete = signal(false);
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);
  readonly draft = new FormControl('', { nonNullable: true });

  protected readonly visible = computed(() => this.infos().length > 0 || this.editing() === 'new');

  constructor() {
    // An entry deleted elsewhere while open would otherwise block every other.
    effect(() => {
      const editing = this.editing();
      if (editing && editing !== 'new' && !this.infos().some(info => info.id === editing)) {
        this.cancel();
      }
    });
  }

  /** Opens an entry in the editor; one at a time, so typed text is never dropped. */
  edit(info: Info): void {
    if (this.editing() || !this.canEdit()(info)) {
      return;
    }
    this.open(info.id, info.content);
  }

  add(): void {
    if (this.editing()) {
      return;
    }
    this.open('new', '');
  }

  cancel(): void {
    if (this.saving()) {
      return;
    }
    this.editing.set(null);
    this.error.set(null);
  }

  async save(): Promise<void> {
    const editing = this.editing();
    if (!editing || this.saving()) {
      return;
    }
    const isNew = editing === 'new';
    const info: { content: string; type: InfoType; owner?: string } = { content: this.draft.value, type: this.type() };
    if (isNew) {
      info.owner = this.user()?.id;
    }
    this.saving.set(true);
    const result = await this.data.storeInfo(info, this.collection(), this.parentId(), isNew ? undefined : editing);
    this.saving.set(false);
    if (this.editing() !== editing) {
      return;
    }
    if (result.success) {
      this.cancel();
    } else {
      this.error.set('Der Eintrag wurde nicht gespeichert. Du darfst ihn vermutlich nicht bearbeiten.');
    }
  }

  async remove(): Promise<void> {
    const editing = this.editing();
    if (!editing || editing === 'new' || this.saving()) {
      return;
    }
    if (!this.confirmDelete()) {
      this.confirmDelete.set(true);
      return;
    }
    this.saving.set(true);
    const deleted = await this.data.deleteInfo(editing);
    this.saving.set(false);
    if (this.editing() !== editing) {
      return;
    }
    if (deleted) {
      this.cancel();
    } else {
      this.error.set('Der Eintrag wurde nicht gelöscht. Du darfst ihn vermutlich nicht bearbeiten.');
    }
  }

  /** Enter or Space on an entry opens it, as a click does; on a link or button inside it they work as usual. */
  key(event: Event, info: Info): void {
    if (event.target !== event.currentTarget || !this.canEdit()(info)) {
      return;
    }
    event.preventDefault();
    this.edit(info);
  }

  private open(id: string, content: string): void {
    this.draft.setValue(content);
    this.confirmDelete.set(false);
    this.error.set(null);
    this.editing.set(id);
  }
}
