import { Routes } from '@angular/router';

/** Routes that exist only outside production builds: design previews. */
export function devRoutes(production: boolean): Routes {
  if (production) {
    return [];
  }
  return [
    {
      path: 'dev/ui',
      loadComponent: () => import('./ui-preview/ui-preview.component').then(m => m.UiPreviewComponent),
    },
  ];
}
