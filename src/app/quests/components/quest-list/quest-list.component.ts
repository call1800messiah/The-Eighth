import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs/operators';

import { AuthService } from '../../../core/services/auth.service';
import { NavigationService } from '../../../core/services/navigation.service';
import { PopoverService } from '../../../core/services/popover.service';
import { ToastService } from '../../../core/services/toast.service';
import { TreeNode, filterTree } from '../../../shared/ui/tree/tree-node';
import { readSetting, storeSetting } from '../../../shared/utils/stored-setting';
import { questNodes, withoutDone } from '../../quest-nodes';
import { QuestsService } from '../../services/quests.service';
import { EditQuestComponent } from '../edit-quest/edit-quest.component';

const FILTER = 'quests-filter';
const SHOW_DONE = 'quests-showCompleted';

/** Abenteuer: every quest the viewer can see with what hangs beneath it; only GMs tick them off. */
@Component({
  selector: 'app-quest-list',
  templateUrl: './quest-list.component.html',
  styleUrl: './quest-list.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false,
})
export class QuestListComponent {
  private readonly popover = inject(PopoverService);
  private readonly questsService = inject(QuestsService);
  private readonly toast = inject(ToastService);

  protected readonly isGM = toSignal(inject(AuthService).user$.pipe(map(user => !!user?.isGM)), { initialValue: false });
  private readonly quests = toSignal(this.questsService.getQuests(), { initialValue: [] });
  protected readonly filter = signal(readSetting(FILTER));
  protected readonly showDone = signal(readSetting(SHOW_DONE) === 'true');
  protected readonly nodes = computed(() => {
    const nodes = questNodes(this.quests(), this.isGM());
    return this.showDone() ? nodes : withoutDone(nodes);
  });
  protected readonly empty = computed(() => !filterTree(this.nodes(), this.filter()).length);
  protected readonly emptyText = computed(() =>
    !this.questsService.loaded() ? 'Lädt …'
      : this.filter().trim() ? 'Kein Abenteuer passt zum Filter.'
      : this.quests().length ? 'Keine offenen Abenteuer.' : 'Noch keine Abenteuer.');

  constructor() {
    inject(NavigationService).setPageLabel('Abenteuer');
  }

  setFilter(text: string): void {
    this.filter.set(text);
    storeSetting(FILTER, text);
  }

  setShowDone(show: boolean): void {
    this.showDone.set(show);
    storeSetting(SHOW_DONE, String(show));
  }

  async toggleDone(node: TreeNode): Promise<void> {
    const { success } = await this.questsService.setCompleted(node.id, !node.done);
    if (!success) this.toast.show('Das Abenteuer wurde nicht geändert.');
  }

  add(): void {
    this.popover.showPopover('Neues Abenteuer', EditQuestComponent, {});
  }
}
