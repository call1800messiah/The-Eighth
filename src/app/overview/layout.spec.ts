import { overviewLayout } from './layout';

describe('overviewLayout', () => {
  const all = { characters: true, sessions: true, pins: true, quests: true, notes: true };

  it('gives a player half columns: sessions and pins beside the characters, quests beside notes', () => {
    expect(overviewLayout({ isGM: false, ...all })).toEqual({
      areas: '"characters sessions" "characters pins" "quests notes"',
      columns: 'minmax(0, 1fr) minmax(0, 1fr)',
      rows: 'auto 1fr auto',
    });
  });

  it('moves a player\'s pins up beside the characters without sessions', () => {
    expect(overviewLayout({ isGM: false, ...all, sessions: false })).toEqual({
      areas: '"characters pins" "quests notes"',
      columns: 'minmax(0, 1fr) minmax(0, 1fr)',
      rows: '1fr auto',
    });
  });

  it('lets a player\'s block take the row alone when its neighbour is missing', () => {
    expect(overviewLayout({ isGM: false, ...all, sessions: false, pins: false }).areas).toBe('"characters characters" "quests notes"');
    expect(overviewLayout({ isGM: false, ...all, quests: false }).areas).toBe('"characters sessions" "characters pins" "notes notes"');
    expect(overviewLayout({ isGM: false, ...all, characters: false }).areas).toBe('"sessions pins" "quests notes"');
  });

  it('gives a GM the group full width, then sessions and pins beside the quests', () => {
    expect(overviewLayout({ isGM: true, ...all, notes: false })).toEqual({
      areas: '"characters characters" "sessions quests" "pins quests"',
      columns: 'minmax(0, 3fr) minmax(0, 2fr)',
      rows: 'auto auto 1fr',
    });
  });

  it('keeps a GM\'s left column a stack of what is there', () => {
    expect(overviewLayout({ isGM: true, ...all, notes: false, pins: false })).toEqual({
      areas: '"characters characters" "sessions quests"',
      columns: 'minmax(0, 3fr) minmax(0, 2fr)',
      rows: 'auto 1fr',
    });
    expect(overviewLayout({ isGM: true, ...all, notes: false, sessions: false }).areas).toBe('"characters characters" "pins quests"');
    expect(overviewLayout({ isGM: true, ...all, notes: false, quests: false }).areas).toBe('"characters characters" "sessions sessions" "pins pins"');
    expect(overviewLayout({ isGM: true, ...all, notes: false, sessions: false, pins: false }).areas).toBe('"characters characters" "quests quests"');
  });

  it('stacks every block in one column until the role is known', () => {
    expect(overviewLayout({ isGM: undefined, ...all, quests: false })).toEqual({
      areas: '"characters" "sessions" "pins" "notes"',
      columns: 'minmax(0, 1fr)',
      rows: 'auto auto auto auto',
    });
  });

  it('gives no areas when nothing is there', () => {
    expect(overviewLayout({ isGM: true, characters: false, sessions: false, pins: false, quests: false, notes: false }).areas).toBe('none');
  });
});
