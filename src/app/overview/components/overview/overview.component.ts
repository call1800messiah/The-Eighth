import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import * as GSheetReader from 'g-sheets-api';

import { environment } from '../../../../environments/environment';
import { AuthService } from '../../../core/services/auth.service';
import { MentionService } from '../../../core/services/mention.service';
import { NavigationService } from '../../../core/services/navigation.service';
import { ToastService } from '../../../core/services/toast.service';
import { UserService } from '../../../core/services/user.service';
import type { Flow } from '../../../flow/models';
import { FlowService } from '../../../flow/services/flow.service';
import type { Note } from '../../../notes/models/note';
import { NotesService } from '../../../notes/services/notes.service';
import type { Person } from '../../../people/models/person';
import { PeopleService } from '../../../people/services/people.service';
import { PersonPinsService } from '../../../people/services/person-pins.service';
import { questNodes, withoutDone } from '../../../quests/quest-nodes';
import { QuestsService } from '../../../quests/services/quests.service';
import { EditedItems } from '../../../shared/utils/edited-items';
import { overviewCharacters } from '../../characters';
import type { CampaignData } from '../../models/campaign-data';
import { overviewLayout } from '../../layout';
import { overviewSessions } from '../../sessions';
import { CampaignService } from '../../services/campaign.service';

/** Übersicht: where the campaign stands, for a player around their characters, for a GM around the group. */
@Component({
  selector: 'app-overview',
  templateUrl: './overview.component.html',
  styleUrl: './overview.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false
})
export class OverviewComponent {
  private readonly pins = inject(PersonPinsService);
  private readonly toast = inject(ToastService);

  protected readonly user = toSignal(inject(AuthService).user$, { initialValue: null });
  protected readonly isGM = computed(() => !!this.user()?.isGM);
  /** Missing until the users have loaded; before, a GM would see a player's page. */
  protected readonly isPlayer = computed(() => this.user()?.isGM === false);

  protected readonly campaign = toSignal(inject(CampaignService).getCampaignInfo(), { initialValue: null });
  protected readonly money = signal(0);
  /** The values as they were when editing began. */
  protected readonly editing = signal<CampaignData | null>(null);

  private readonly people = toSignal(inject(PeopleService).getPeople(), { initialValue: [] as Person[] });
  private readonly users = toSignal(inject(UserService).getUsers(), { initialValue: [] });
  protected readonly characters = computed(() => overviewCharacters(this.people(), this.users(), this.user()));

  private readonly flows = toSignal(inject(FlowService).getFlows(), { initialValue: [] as Flow[] });
  private readonly targets = toSignal(inject(MentionService).getTargets(), { initialValue: null });
  protected readonly sessions = computed(() => overviewSessions(this.flows(), this.targets(), this.user(), new Date()));

  private readonly quests = toSignal(inject(QuestsService).getQuests(), { initialValue: [] });
  /** Never with progress: a number would tell of hidden quests. GMs get the access indicator. */
  protected readonly openQuests = computed(() =>
    withoutDone(questNodes(this.quests().filter(quest => quest.status !== 'draft'), false, this.isGM())));

  private readonly pinnedIds = toSignal(this.pins.watch(), { initialValue: [] as string[] });
  protected readonly pinned = computed(() => {
    const people = new Map(this.people().map(person => [person.id, person]));
    return this.pinnedIds().map(id => people.get(id)).filter(person => !!person);
  });

  /** Pins, and for a player the notes. */
  protected readonly hasSide = computed(() => !!this.pinned().length || this.isPlayer());
  /** Where the blocks stand on a wide pane; one column in source order below that. */
  protected readonly layout = computed(() => overviewLayout({
    isGM: this.user()?.isGM,
    characters: !!this.characters().length,
    sessions: !!this.sessions().length,
    quests: !!this.openQuests().length,
    side: this.hasSide(),
  }));

  private readonly noteService = inject(NotesService);
  protected readonly edited = new EditedItems<Note>();
  private readonly allNotes = toSignal(this.noteService.getNotes(), { initialValue: [] as Note[] });
  protected readonly categories = computed(() =>
    [...new Set(this.allNotes().map(note => note.category?.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'de')));
  protected readonly notesLoaded = this.noteService.loaded;
  /** The viewer's own, newest first. */
  protected readonly notes = computed(() => this.edited.hold(this.allNotes()
    .filter(note => note.owner === this.user()?.id)
    .sort((a, b) => (b.created?.getTime() ?? 0) - (a.created?.getTime() ?? 0))));
  protected readonly withImages = toSignal(this.noteService.getNotesWithImages(), { initialValue: new Set<string>() as ReadonlySet<string> });

  constructor() {
    inject(NavigationService).setPageLabel('Übersicht');
    this.getMoney();
  }

  async unpin(person: Person): Promise<void> {
    if (!await this.pins.toggle(person.id, false)) this.toast.show('Lösen ist fehlgeschlagen.');
  }

  private getMoney(): void {
    const sheets = environment.tenantData[environment.tenant].googleSheets;
    if (!sheets?.apiKey || !sheets?.financeSheet) return;
    GSheetReader.default(
      { apiKey: sheets.apiKey, sheetId: sheets.financeSheet, sheetName: 'Summe' },
      results => this.money.set(parseFloat(results[0]?.Summe) || 0),
      error => console.error(error),
    ).then();
  }
}
