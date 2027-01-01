import { Component, EventEmitter, Output, ChangeDetectionStrategy, signal } from '@angular/core';

/** A lock in front of a destructive button: open it to enable the button. */
@Component({
  selector: 'app-unlock-button',
  templateUrl: './unlock-button.component.html',
  styleUrls: ['./unlock-button.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false
})
export class UnlockButtonComponent {
  @Output() toggle = new EventEmitter<boolean>();
  readonly state = signal(false);

  toggleState(): void {
    this.state.set(!this.state());
    this.toggle.emit(this.state());
  }
}
