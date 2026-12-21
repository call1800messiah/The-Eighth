import { Component, ChangeDetectionStrategy } from '@angular/core';

import { environment } from '../environments/environment';



@Component({
  selector: 'app-root',
  templateUrl: './app.component.html',
  styleUrls: ['./app.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager, // old pages and forms inside rely on it
  standalone: false
})
export class AppComponent {
  constructor() {
    document.body.classList.add(environment.tenant);
  }
}
