import { Component, OnInit, ChangeDetectionStrategy, DestroyRef, ElementRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { BehaviorSubject, combineLatest, Observable } from 'rxjs';
import { delay, filter, map, take } from 'rxjs/operators';
import { faPlus } from '@fortawesome/free-solid-svg-icons';


import type { Achievement } from '../../models/achievement';
import type { AuthUser } from '../../../auth/models/auth-user';
import { AchievementService } from '../../services/achievement.service';
import { PopoverService } from '../../../core/services/popover.service';
import { EditAchievementComponent } from '../edit-achievement/edit-achievement.component';
import { AuthService } from '../../../core/services/auth.service';
import { matchesFilterQuery, parseFilterQuery } from '../../../shared/utils/filter-query';



@Component({
  selector: 'app-list',
  templateUrl: './list.component.html',
  styleUrls: ['./list.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false
})
export class ListComponent implements OnInit {
  private achievementService = inject(AchievementService);
  private auth = inject(AuthService);
  private destroyRef = inject(DestroyRef);
  private element = inject<ElementRef<HTMLElement>>(ElementRef);
  private popover = inject(PopoverService);
  private route = inject(ActivatedRoute);

  /** Achievement a person page linked to (`/achievements?achievement=<id>`). */
  highlightedAchievementId: string | null = null;
  filteredAchievements$: Observable<Achievement[]>;
  faPlus = faPlus;
  filterText: BehaviorSubject<string>;
  initialFilterText: string;
  user: AuthUser;
  /**
   * While set, the filter shows this text for one visit only and is not
   * stored: a link cleared the stored filter. Typing ends it.
   */
  private transientFilterText: string | null = null;

  constructor() {
    this.user = this.auth.user;
    this.initialFilterText = localStorage.getItem('achievements-filter') || '';
    this.filterText = new BehaviorSubject<string>(this.initialFilterText);
    this.filteredAchievements$ = combineLatest([
      this.achievementService.getAchievements(),
      this.filterText,
    ]).pipe(
      map(this.filterAchievements)
    );

    this.route.queryParamMap.pipe(
      map(params => params.get('achievement')),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(achievementId => this.highlightAchievement(achievementId));
  }

  ngOnInit(): void {
  }


  onFilterChanged(text: string) {
    if (text !== this.transientFilterText) {
      this.transientFilterText = null;
      localStorage.setItem('achievements-filter', text);
    }
    this.filterText.next(text);
  }


  /**
   * Achievements have no page of their own, so a link to one lands here. The
   * stored filter could hide it, so it is cleared for this visit.
   */
  private highlightAchievement(achievementId: string | null) {
    this.highlightedAchievementId = achievementId;
    if (!achievementId) {
      return;
    }
    this.transientFilterText = '';
    this.initialFilterText = '';
    this.filterText.next('');
    this.filteredAchievements$.pipe(
      filter(achievements => achievements.some(achievement => achievement.id === achievementId)),
      take(1),
      delay(0),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(() => {
      this.element.nativeElement.querySelector(`[data-achievement-id="${CSS.escape(achievementId)}"]`)
        ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  }


  showAddDialog() {
    this.popover.showPopover('Neues Achievement', EditAchievementComponent);
  }


  private filterAchievements(data): Achievement[] {
    const [achievements, text] = data;
    const query = parseFilterQuery(text);
    return achievements.filter((achievement: Achievement) => (
      matchesFilterQuery(query, [achievement.name, achievement.description])
    ));
  }
}
