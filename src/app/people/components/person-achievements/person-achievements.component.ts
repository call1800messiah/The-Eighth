import { Component, Input, ChangeDetectionStrategy } from '@angular/core';
import { faTrophy } from '@fortawesome/free-solid-svg-icons';

import type { Achievement } from '../../../achievements/models/achievement';



/**
 * The achievements of a player character as a row of icons. Achievements
 * have no page of their own, so each links to its card in the list.
 */
@Component({
  selector: 'app-person-achievements',
  templateUrl: './person-achievements.component.html',
  styleUrls: ['./person-achievements.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false
})
export class PersonAchievementsComponent {
  @Input() achievements: Achievement[] = [];
  faTrophy = faTrophy;
}
