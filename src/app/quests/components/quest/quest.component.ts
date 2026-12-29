import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked, viewChildren } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { of } from 'rxjs';
import { map, startWith, switchMap } from 'rxjs/operators';

import type { InfoType } from '../../../core/enums/info-type.enum';
import type { LookupRef } from '../../../core/models/lookup';
import { AuthService } from '../../../core/services/auth.service';
import { ConfigService } from '../../../core/services/config.service';
import { DataService } from '../../../core/services/data.service';
import { MentionService } from '../../../core/services/mention.service';
import { NavigationService } from '../../../core/services/navigation.service';
import { PopoverService } from '../../../core/services/popover.service';
import { ToastService } from '../../../core/services/toast.service';
import { visibleName } from '../../../people/person-access';
import { extractMentions, mentionKey } from '../../../shared/markdown/mentions';
import type { Info } from '../../../shared/models/info';
import { UiInfoWidgetComponent } from '../../../shared/ui/info-widget/info-widget.component';
import { ancestorsOf, findNode } from '../../../shared/ui/tree/tree-node';
import type { Quest } from '../../models/quest';
import { questNodes, questProgress } from '../../quest-nodes';
import { QuestsService } from '../../services/quests.service';
import { EditQuestComponent, EditQuestProps } from '../edit-quest/edit-quest.component';

/** One quest: what it is about, what hangs beneath it and who is involved. */
@Component({
  selector: 'app-quest',
  templateUrl: './quest.component.html',
  styleUrl: './quest.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false,
})
export class QuestComponent {
  private readonly data = inject(DataService);
  private readonly navigation = inject(NavigationService);
  private readonly popover = inject(PopoverService);
  private readonly questsService = inject(QuestsService);
  private readonly toast = inject(ToastService);

  protected readonly collection = QuestsService.collection;
  protected readonly categories = Object.entries(ConfigService.infoTypes)
    .map(([key, label]) => ({ type: Number(key) as InfoType, label }));

  private readonly user = toSignal(inject(AuthService).user$, { initialValue: null });
  private readonly mentionTargets = toSignal(inject(MentionService).getTargets(), { initialValue: [] });
  private readonly quests = toSignal(this.questsService.getQuests(), { initialValue: [] });
  private readonly id = toSignal(inject(ActivatedRoute).paramMap.pipe(map(params => params.get('id'))), { initialValue: null });

  protected readonly quest = computed(() => this.quests().find(quest => quest.id === this.id()) ?? null);
  /** The quests have loaded and this one is not among them. */
  protected readonly missing = computed(() => !this.quest() && this.questsService.loaded());
  protected readonly infos = toSignal(toObservable(this.id).pipe(
    switchMap(id => id ? this.data.getInfos(id, QuestsService.collection).pipe(startWith(null)) : of(null)),
  ), { initialValue: null });

  protected readonly isGM = computed(() => !!this.user()?.isGM);
  protected readonly canEdit = computed(() => this.isGM() || (!!this.user() && this.user()!.id === this.quest()?.owner));
  protected readonly canEditInfo = computed(() => {
    const user = this.user();
    return (info: Info) => !!user && (!!user.isGM || user.id === info.owner);
  });

  protected readonly kind = computed(() => {
    const label = QuestsService.questTypes[this.quest()?.type];
    return label ? { label, variant: 'quest' as const } : null;
  });
  protected readonly crumbs = computed(() => [
    { label: 'Abenteuer', link: '/quests' },
    ...(this.quest() ? ancestorsOf(this.quests(), this.quest()!) : []).map(quest => ({ label: quest.name, link: `/quests/${quest.id}` })),
  ]);
  /** GM only, see questNodes(). */
  protected readonly progress = computed(() => this.isGM() && this.quest() ? questProgress(this.quest()!) : null);

  private readonly subs = computed(() => findNode(questNodes(this.quests(), this.isGM()), this.id() ?? '')?.children ?? []);
  protected readonly openSubs = computed(() => this.subs().filter(node => !node.done));
  protected readonly doneSubs = computed(() => this.subs().filter(node => node.done));
  protected readonly showDone = signal(false);

  /** Everything the quest's texts mention that the viewer can see, each once. */
  protected readonly involved = computed<LookupRef[]>(() => {
    const quest = this.quest();
    if (!quest) return [];
    const targets = new Map(this.mentionTargets().map(target => [mentionKey(target.entityType, target.entityId), target]));
    const texts = [quest.description, ...[...(this.infos()?.values() ?? [])].flat().map(info => info.content)];
    const keys = new Set(texts.flatMap(extractMentions).map(ref => mentionKey(ref.entityType, ref.entityId)));
    keys.delete(mentionKey('quest', quest.id));
    return [...keys]
      .map(key => targets.get(key))
      .filter(target => !!target)
      .map(target => ({
        type: target.entityType,
        id: target.entityId,
        name: target.entityType === 'person' ? visibleName(this.user(), { name: target.name, owner: target.owner }) : target.name,
      }))
      .sort((a, b) => a.name.localeCompare(b.name, 'de'));
  });

  protected readonly editing = signal(false);
  protected readonly saving = signal(false);
  private readonly widgets = viewChildren(UiInfoWidgetComponent);

  constructor() {
    effect(() => {
      this.id();
      untracked(() => {
        this.editing.set(false);
        this.showDone.set(false);
      });
    });
    effect(() => this.navigation.setPageLabel(this.quest()?.name ?? 'Abenteuer', '/quests'));
  }

  addInfo(type: InfoType): void {
    this.widgets().find(widget => widget.type() === type)?.add();
  }

  addSub(quest: Quest): void {
    this.popover.showPopover<EditQuestProps>(`Neues Teilabenteuer von ${quest.name}`, EditQuestComponent, {
      parent: { id: quest.id, name: quest.name },
    });
  }

  async setCompleted(id: string, completed: boolean): Promise<void> {
    if (this.saving()) return;
    this.saving.set(true);
    const { success } = await this.questsService.setCompleted(id, completed);
    this.saving.set(false);
    if (!success) this.toast.show('Das Abenteuer wurde nicht geändert.');
  }
}
