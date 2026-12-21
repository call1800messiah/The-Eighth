import { parseQuickEntry } from './quick-entry';

describe('parseQuickEntry', () => {
  it('subtracts a minus value', () => {
    expect(parseQuickEntry('-7', 25)).toBe(18);
    expect(parseQuickEntry('−7', 25)).toBe(18);
  });

  it('adds a plus value', () => {
    expect(parseQuickEntry('+3', 25)).toBe(28);
  });

  it('sets a plain value', () => {
    expect(parseQuickEntry('12', 25)).toBe(12);
    expect(parseQuickEntry(' 12 ', 25)).toBe(12);
    expect(parseQuickEntry('0', 25)).toBe(0);
  });

  it('allows spaces after the sign', () => {
    expect(parseQuickEntry('- 7', 25)).toBe(18);
  });

  it('rejects anything else', () => {
    for (const text of ['', ' ', '+', '-', 'abc', '--3', '3+', '1.5', '7-2']) {
      expect(parseQuickEntry(text, 25)).withContext(JSON.stringify(text)).toBeNull();
    }
  });
});
