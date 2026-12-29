import { NO_CATEGORY, filterEnemies, groupByCategory } from './enemy-list.component';
import type { Enemy } from '../../models/enemy';

describe('enemy list groupByCategory', () => {
  const enemy = (id: string, category: string | null, parentId: string | null = null): Enemy => ({
    id, name: id, category, parentId, image: null, ownStats: {}, stats: {}, collection: 'enemies', access: [], differs: [],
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

  it('keeps a base with only the variants that match', () => {
    const shaman = { ...enemy('Schamane', 'Fußvolk', 'Ork') };
    const chief = { ...enemy('Häuptling', 'Fußvolk', 'Ork') };
    const ork = { ...enemy('Ork', 'Fußvolk'), variants: [shaman, chief] };
    const dragon = enemy('Drache', null);
    const found = (text: string) => filterEnemies([ork, shaman, chief, dragon], text).map(e => [e.id, e.variants.map(v => v.id)]);
    expect(found('schamane')).toEqual([['Ork', ['Schamane']]]);
    expect(found('fußvolk')).toEqual([['Ork', ['Schamane', 'Häuptling']]]);
    expect(found('drache')).toEqual([['Drache', []]]);
  });
});
