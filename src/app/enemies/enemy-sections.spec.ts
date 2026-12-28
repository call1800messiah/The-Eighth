import { dsa4 } from '../../../libs/stat-blocks/testing/dsa4';
import { enemySections, sectionStats, unknownStats } from './enemy-sections';

describe('enemy sections', () => {
  const main = ['mu', 'kl'];
  const sections = enemySections(dsa4, main);

  it('covers every field exactly once', () => {
    const keys = sections.flatMap(section => section.schema.fields.map(field => field.key));
    expect([...keys].sort()).toEqual(dsa4.fields.map(field => field.key).sort());
  });

  it('puts tables and texts on their own and the source last', () => {
    expect(sections.find(section => section.key === 'attacks')!.schema.fields.length).toBe(1);
    expect(sections[sections.length - 1].key).toBe('source');
    expect(enemySections({ ...dsa4, fields: [] }, main)).toEqual([]);
  });

  it('separates a section\'s values from the rest', () => {
    const combat = sections.find(section => section.key === 'combat')!;
    expect(sectionStats(combat, { lep: 30, attacks: [], gw: 3 })).toEqual({ lep: 30 });
    expect(sectionStats(combat, undefined)).toEqual({});
    expect(unknownStats(dsa4, { lep: 30, gw: 3 })).toEqual({ gw: 3 });
  });
});
