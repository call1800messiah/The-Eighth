import { HEALTH_LABELS, healthState } from './health';

describe('healthState', () => {
  const t = [75, 50, 25];

  it('maps the share of the pool left to a state', () => {
    expect(healthState(30, 30, t)).toBe('fine');
    expect(healthState(23, 30, t)).toBe('fine');
    expect(healthState(22, 30, t)).toBe('hurt');
    expect(healthState(8, 30, t)).toBe('badly-hurt');
    expect(healthState(7, 30, t)).toBe('critical');
  });

  it('gives a boundary to the worse state', () => {
    expect(healthState(15, 30, t)).toBe('badly-hurt');
  });

  it('is down at zero or below', () => {
    expect(healthState(0, 30, t)).toBe('down');
    expect(healthState(-3, 30, t)).toBe('down');
  });

  it('is null without a usable pool', () => {
    expect(healthState(5, 0, t)).toBeNull();
    expect(healthState(NaN, 30, t)).toBeNull();
    expect(healthState(null, 30, t)).toBeNull();
    expect(healthState(5, null, t)).toBeNull();
  });

  it('has the fixed lowercase labels', () => {
    expect(HEALTH_LABELS).toEqual({
      fine: 'kaum verletzt',
      hurt: 'verletzt',
      'badly-hurt': 'schwer verletzt',
      critical: 'kritisch',
      down: 'kampfunfähig',
    });
  });
});
