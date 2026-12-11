import { NO_CATEGORY, groupByCategory } from './enemy-list.component';
import type { Enemy } from '../../models/enemy';

describe('enemy list groupByCategory', () => {
  const enemy = (id: string, category: string | null, parentId: string | null = null): Enemy => ({
    id, name: id, category, parentId, image: null, ownStats: {}, stats: {}, differs: [],
    status: 'published', owner: null, variants: [],
  });

  it('groups bases by category, sorted, uncategorised last, variants left to their base', () => {
    const groups = groupByCategory([
      enemy('ork', 'Fußvolk'),
      enemy('drache', null),
      enemy('abishai', 'Spezialgegner'),
      enemy('ork-schamane', 'Fußvolk', 'ork'),
      enemy('goblin', 'Fußvolk'),
    ]);
    expect(groups.map((g) => [g.name, g.enemies.map((e) => e.id)])).toEqual([
      ['Fußvolk', ['ork', 'goblin']],
      ['Spezialgegner', ['abishai']],
      [NO_CATEGORY, ['drache']],
    ]);
  });
});
