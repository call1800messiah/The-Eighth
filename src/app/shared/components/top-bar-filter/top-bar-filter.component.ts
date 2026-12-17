import { Component, EventEmitter, Input, OnChanges, OnDestroy, OnInit, Output, SimpleChanges, ChangeDetectionStrategy } from '@angular/core';
import { UntypedFormControl } from '@angular/forms';
import { debounceTime, distinctUntilChanged, startWith } from 'rxjs/operators';
import { Subscription } from 'rxjs';



@Component({
  selector: 'app-top-bar-filter',
  templateUrl: './top-bar-filter.component.html',
  styleUrls: ['./top-bar-filter.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false
})
export class TopBarFilterComponent implements OnChanges, OnInit, OnDestroy {
  @Input() text: string;
  @Input() placeholder: string;
  @Output() filterChanged = new EventEmitter<string>();
  textFilter: UntypedFormControl;
  subscription = new Subscription();

  constructor() {
  }

  /** A text set after the start replaces what the input shows; the parent already knows it, so nothing is emitted. */
  ngOnChanges(changes: SimpleChanges): void {
    if (changes['text'] && !changes['text'].firstChange && this.textFilter) {
      this.textFilter.setValue(this.text || '', { emitEvent: false });
    }
  }

  ngOnInit(): void {
    this.textFilter = new UntypedFormControl(this.text || '');
    this.subscription.add(
      this.textFilter.valueChanges.pipe(
        startWith(this.text || ''),
        debounceTime(300),
        distinctUntilChanged(),
      ).subscribe((text) => {
        this.filterChanged.emit(text);
      })
    );
  }

  ngOnDestroy(): void {
    this.subscription.unsubscribe();
  }
}
