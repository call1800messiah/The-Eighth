import { devRoutes } from './dev-routes';

describe('devRoutes', () => {
  it('adds no route to a production build', () => {
    expect(devRoutes(true)).toEqual([]);
  });

  it('adds the UI preview at dev/ui outside production', () => {
    const routes = devRoutes(false);
    expect(routes.length).toBe(1);
    expect(routes[0].path).toBe('dev/ui');
    expect(routes[0].loadComponent).toBeDefined();
  });
});

describe('devRoutes in production builds', () => {
  it('has a stand-in without routes', async () => {
    const prod = await import('./dev-routes.prod');
    expect(prod.devRoutes(false)).toEqual([]);
  });
});
