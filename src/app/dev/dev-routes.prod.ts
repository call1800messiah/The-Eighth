import { Routes } from '@angular/router';

/**
 * Production stand-in for dev-routes.ts (angular.json fileReplacements): no
 * import() of the previews, so the bundler cannot ship them.
 */
export function devRoutes(_production: boolean): Routes {
  return [];
}
