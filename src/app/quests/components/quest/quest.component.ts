import { Component, OnDestroy, OnInit, ChangeDetectionStrategy, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { faBars } from '@fortawesome/free-solid-svg-icons';
import { Observable, Subscription } from 'rxjs';
import { switchMap } from 'rxjs/operators';

import type { Quest } from '../../models/quest';
import type { Info } from '../../../shared/models/info';
import type { Menu } from '../../../shared/models/menu';
import { InfoType } from '../../../core/enums/info-type.enum';
import { DataService } from '../../../core/services/data.service';
import { NavigationService } from '../../../core/services/navigation.service';
import { PopoverService } from '../../../core/services/popover.service';
import { EditInfoComponent } from '../../../shared/components/edit-info/edit-info.component';
import { QuestsService } from '../../services/quests.service';
import { EditQuestComponent } from '../edit-quest/edit-quest.component';
import { EditAccessComponent } from '../../../shared/components/edit-access/edit-access.component';



@Component({
  selector: 'app-quest',
  templateUrl: './quest.component.html',
  styleUrls: ['./quest.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false
})
export class QuestComponent implements OnInit, OnDestroy {
  private data = inject(DataService);
  private navigation = inject(NavigationService);
  private popover = inject(PopoverService);
  private questService = inject(QuestsService);
  private route = inject(ActivatedRoute);

  faBars = faBars;
  infos$: Observable<Map<InfoType, Info[]>>;
  menu: Menu = {
    actions: [
      {
        label: 'Daten ändern',
        action: this.editQuest.bind(this),
        restricted: true,
      },
      {
        label: 'Zugriff regeln',
        action: this.editAccess.bind(this),
        restricted: true,
      },
      {
        label: 'Neue Info',
        action: this.addDetail.bind(this)
      }
    ]
  };
  menuOpen = false;
  quest: Quest;
  questSub: Subscription;
  questTypes = QuestsService.questTypes;

  ngOnInit(): void {
    this.questSub = this.route.paramMap.pipe(
      switchMap(params => this.questService.getQuestById(params.get('id'))),
    ).subscribe((quest) => {
      if (quest) {
        this.quest = quest;
        this.navigation.setPageLabel(this.quest.name, '/quests');
        this.infos$ = this.data.getInfos(this.quest.id, QuestsService.collection);
      }
    });
  }

  ngOnDestroy() {
    this.questSub.unsubscribe();
  }



  editDetail(info: Info) {
    this.popover.showPopover('Info editieren', EditInfoComponent, {
      collection: QuestsService.collection,
      info,
      parentId: this.quest.id
    });
  }


  toggleMenu(e) {
    e.preventDefault();
    this.menuOpen = !this.menuOpen;
  }


  private addDetail() {
    this.popover.showPopover('Neue Info', EditInfoComponent, {
      collection: QuestsService.collection,
      parentId: this.quest.id
    });
  }


  private editAccess() {
    this.popover.showPopover('Zugriff regeln', EditAccessComponent, {
      collection: QuestsService.collection,
      documentId: this.quest.id,
    });
  }


  private editQuest() {
    this.popover.showPopover(this.quest.name, EditQuestComponent, this.quest);
  }
}
