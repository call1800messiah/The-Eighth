import { Component, OnInit, ChangeDetectionStrategy, inject } from '@angular/core';
import { BehaviorSubject, combineLatest, Observable } from 'rxjs';
import { map, tap } from 'rxjs/operators';
import { faPlus } from '@fortawesome/free-solid-svg-icons';

import { QuestsService } from '../../services/quests.service';
import { Quest } from '../../models/quest';
import { PopoverService } from '../../../core/services/popover.service';
import { EditQuestComponent } from '../edit-quest/edit-quest.component';
import { matchesFilterQuery, parseFilterQuery } from '../../../shared/utils/filter-query';



@Component({
  selector: 'app-quest-list',
  templateUrl: './quest-list.component.html',
  styleUrls: ['./quest-list.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false
})
export class QuestListComponent implements OnInit {
  private questsService = inject(QuestsService);
  private popover = inject(PopoverService);

  faPlus = faPlus;
  showCompleted: boolean;
  filteredQuests$: Observable<Quest[]>;
  filterText: BehaviorSubject<string>;
  initialFilterText: string;
  quests$: Observable<Quest[]>;

  constructor() {
    this.showCompleted = JSON.parse(localStorage.getItem('quests-showCompleted')) || false;
    this.initialFilterText = localStorage.getItem('quests-filter') || '';
    this.filterText = new BehaviorSubject<string>(this.initialFilterText);
    this.filteredQuests$ = combineLatest([
      this.questsService.getQuests(),
      this.filterText,
    ]).pipe(
      map(this.filterQuestsByText)
    );
    this.quests$ = this.questsService.getQuests().pipe(
      map((quests) => quests.filter((quest) => !quest.parent)),
    );
  }

  ngOnInit(): void {
  }



  onFilterChanged(text: string) {
    localStorage.setItem('quests-filter', text);
    this.filterText.next(text);
  }


  onSetShowCompleted() {
    localStorage.setItem('quests-showCompleted', JSON.stringify(this.showCompleted));
  }


  showAddDialog() {
    this.popover.showPopover('Neue Quest', EditQuestComponent);
  }


  private filterQuestsByText(data: [Quest[], string]): Quest[] {
    const [quests, text] = data;
    const query = parseFilterQuery(text);
    return quests.filter((quest) => matchesFilterQuery(query, [quest.name, QuestsService.questTypes[quest.type], quest.description]));
  }
}
