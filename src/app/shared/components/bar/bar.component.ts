import { Component, EventEmitter, Input, Output, ChangeDetectionStrategy } from '@angular/core';

import type { Bar } from '../../models';



@Component({
  selector: 'app-bar',
  templateUrl: './bar.component.html',
  styleUrls: ['./bar.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false
})
export class BarComponent {
  @Input() bar: Bar;
  @Output() barClicked = new EventEmitter();


  /** The filled part, 0 to 100 % of the bar. */
  get width(): string {
    return this.bar.current > 0 ? `${this.bar.current / this.bar.max * 100}%` : '0';
  }


  /** How far the value is above the maximum or below zero. */
  get extraWidth(): string {
    let extra = 0;
    if (this.bar.current > this.bar.max) {
      extra = this.bar.current - this.bar.max;
    } else if (this.bar.current < 0) {
      extra = Math.abs(this.bar.current);
    }
    return extra ? `${extra / this.bar.max * 100}%` : '0';
  }



  onBarClicked() {
    this.barClicked.emit();
  }
}
