import { provideZoneChangeDetection } from '@angular/core';
import { platformBrowser } from '@angular/platform-browser';

import { AppModule } from './app/app.module';
import { applyTextSize, cachedTextSize } from './app/core/text-size';

// Before the first render, so the page does not jump.
applyTextSize(cachedTextSize());

platformBrowser().bootstrapModule(AppModule, {
  applicationProviders: [provideZoneChangeDetection({ eventCoalescing: true })],
})
  .catch(err => console.error(err));
