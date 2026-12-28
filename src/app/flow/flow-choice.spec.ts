import { chooseTarget, nextFlow } from './flow-choice';

describe('flow choice', () => {
  const flow = (id: string, date: Date): any => ({ id, date, items: [] });
  const now = new Date(2026, 11, 28, 20, 0);
  const past = flow('past', new Date(2026, 11, 4, 1));
  const today = flow('today', new Date(2026, 11, 28, 1));
  const soon = flow('soon', new Date(2027, 0, 1, 1));
  const later = flow('later', new Date(2027, 1, 1, 1));

  it('takes the earliest session dated today or later as the next', () => {
    expect(nextFlow([later, soon, past], now)?.id).toBe('soon');
    expect(nextFlow([later, today, soon], now)?.id).toBe('today');
    expect(nextFlow([past], now)).toBeNull();
  });

  it('adds to the flow on screen, else the running one, else the next', () => {
    const flows = [later, soon, past];
    const pick = (url: string, running: string | null) => {
      const target = chooseTarget(flows, url, running, now);
      return target && [target.flow.id, target.onScreen];
    };
    expect(pick('/flow/past?x=1', 'later')).toEqual(['past', true]);
    expect(pick('/people/p1', 'past')).toEqual(['past', false]);
    expect(pick('/flow', null)).toEqual(['soon', false]);
    expect(pick('/flow/gone', 'gone')).toEqual(['soon', false]);
    expect(chooseTarget([past], '/', null, now)).toBeNull();
  });
});
