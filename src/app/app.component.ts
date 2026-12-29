import { Component, ChangeDetectionStrategy, inject } from '@angular/core';

import { environment } from '../environments/environment';
import { TextSizeService } from './core/services/text-size.service';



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
    // Follows the signed-in user's text size from here on.
    inject(TextSizeService);
  }
}
