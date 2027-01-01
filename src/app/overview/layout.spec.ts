import { overviewLayout } from './layout';

describe('overviewLayout', () => {
  const all = { characters: true, sessions: true, quests: true, side: true };

  it('gives a player half columns: characters beside sessions, quests beside notes', () => {
    expect(overviewLayout({ isGM: false, ...all })).toEqual({
      areas: '"characters sessions" "quests side"',
      columns: 'minmax(0, 1fr) minmax(0, 1fr)',
      rows: 'auto auto',
    });
  });

  it('lets a player\'s block take the row alone when its neighbour is missing', () => {
    expect(overviewLayout({ isGM: false, ...all, sessions: false }).areas).toBe('"characters characters" "quests side"');
    expect(overviewLayout({ isGM: false, ...all, quests: false }).areas).toBe('"characters sessions" "side side"');
    expect(overviewLayout({ isGM: false, ...all, characters: false, sessions: false }).areas).toBe('"quests side"');
  });

  it('gives a GM the group full width, then sessions beside quests and pins', () => {
    expect(overviewLayout({ isGM: true, ...all })).toEqual({
      areas: '"characters characters" "sessions quests" "sessions side"',
      columns: 'minmax(0, 3fr) minmax(0, 2fr)',
      rows: 'auto auto 1fr',
    });
  });

  it('keeps a GM\'s right column a stack of what is there', () => {
    expect(overviewLayout({ isGM: true, ...all, side: false })).toEqual({
      areas: '"characters characters" "sessions quests"',
      columns: 'minmax(0, 3fr) minmax(0, 2fr)',
      rows: 'auto 1fr',
    });
    expect(overviewLayout({ isGM: true, ...all, sessions: false }).areas).toBe('"characters characters" "quests quests" "side side"');
    expect(overviewLayout({ isGM: true, ...all, quests: false, side: false }).areas).toBe('"characters characters" "sessions sessions"');
  });

  it('gives a GM with sessions and pins but no quests the pins beside the sessions, without a gap', () => {
    expect(overviewLayout({ isGM: true, ...all, quests: false })).toEqual({
      areas: '"characters characters" "sessions side"',
      columns: 'minmax(0, 3fr) minmax(0, 2fr)',
      rows: 'auto 1fr',
    });
  });

  it('stacks every block in one column until the role is known', () => {
    expect(overviewLayout({ isGM: undefined, ...all, quests: false })).toEqual({
      areas: '"characters" "sessions" "side"',
      columns: 'minmax(0, 1fr)',
      rows: 'auto auto auto',
    });
  });

  it('gives no areas when nothing is there', () => {
    expect(overviewLayout({ isGM: true, characters: false, sessions: false, quests: false, side: false }).areas).toBe('none');
  });
});
