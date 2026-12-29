import { ChangeDetectionStrategy, Component, EventEmitter, Input, OnInit, Output, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, Validators } from '@angular/forms';

import { QuestType, type Quest } from '../../models';
import type { PopoverChild } from '../../../shared';
import { branchIds } from '../../../shared/ui/tree/tree-node';
import { QuestsService } from '../../services/quests.service';

/** The quest to edit; without an id a new one, which may name its parent. */
export type EditQuestProps = Partial<Quest>;

/**
 * A quest's own values: in its page's header, or in the panel for a new one.
 * Whether it is done is not among them: the GM ticks that off on the page and
 * in the list, and an owner's save must not touch it.
 */
@Component({
  selector: 'app-edit-quest',
  templateUrl: './edit-quest.component.html',
  styleUrl: './edit-quest.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false,
})
export class EditQuestComponent implements OnInit, PopoverChild {
  private readonly questsService = inject(QuestsService);

  @Input() props: EditQuestProps = {};
  @Output() dismissPopover = new EventEmitter<boolean>();

  protected readonly questTypes = Object.entries(QuestsService.questTypes).map(([key, label]) => ({ key, label }));
  private readonly questId = signal<string | undefined>(undefined);
  private readonly quests = toSignal(this.questsService.getQuests(), { initialValue: [] });
  /** Not the quest itself or anything beneath it. */
  protected readonly parents = computed(() => {
    const own = this.questId() ? branchIds(this.quests(), this.questId()!) : new Set<string>();
    return this.quests().filter(quest => !own.has(quest.id));
  });
  protected readonly saving = signal(false);
  protected readonly error = signal(false);

  readonly form = new FormGroup({
    name: new FormControl('', { nonNullable: true, validators: Validators.required }),
    parentId: new FormControl<string | null>(null),
    type: new FormControl<QuestType>(QuestType.Main, { nonNullable: true, validators: Validators.required }),
    description: new FormControl('', { nonNullable: true }),
  });

  ngOnInit(): void {
    const { id, name, parent, type, description } = this.props;
    this.questId.set(id);
    this.form.reset({
      name: name ?? '',
      parentId: parent?.id ?? null,
      type: type ?? (parent ? QuestType.Sub : QuestType.Main),
      description: description ?? '',
    });
  }

  async save(): Promise<void> {
    if (this.form.invalid || this.saving()) return;
    this.saving.set(true);
    this.error.set(false);
    const { success } = await this.questsService.store(this.form.getRawValue() as Partial<Quest>, this.props.id);
    this.saving.set(false);
    if (success) this.dismissPopover.emit(true);
    else this.error.set(true);
  }
}
