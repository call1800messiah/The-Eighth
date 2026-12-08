/** The pools a combatant tracks, in the order they are shown. */
export const POOL_ATTRIBUTES = ['lep', 'aup', 'asp', 'kep'] as const;

/** Percentages at which the state worsens when the tenant sets none. */
export const DEFAULT_THRESHOLDS = [75, 50, 25];

export type HealthState = 'fine' | 'hurt' | 'badly-hurt' | 'critical' | 'down';

export const HEALTH_LABELS: Record<HealthState, string> = {
  fine: 'kaum verletzt',
  hurt: 'verletzt',
  'badly-hurt': 'schwer verletzt',
  critical: 'kritisch',
  down: 'kampfunfähig',
};

/**
 * Coarse state of a pool for players, from the percentage left. `thresholds`
 * are the three percentages [a, b, c] in descending order; a boundary belongs
 * to the worse state. Null when there is nothing to compare against.
 */
export function healthState(
  current: number | null | undefined,
  max: number | null | undefined,
  thresholds: number[],
): HealthState | null {
  if (typeof current !== 'number' || typeof max !== 'number' || Number.isNaN(current) || Number.isNaN(max) || max <= 0) {
    return null;
  }
  if (current <= 0) return 'down';
  const [a, b, c] = thresholds;
  const percent = (current / max) * 100;
  if (percent > a) return 'fine';
  if (percent > b) return 'hurt';
  if (percent > c) return 'badly-hurt';
  return 'critical';
}
