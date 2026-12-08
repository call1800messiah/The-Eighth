/** Percentages at which the state worsens when the tenant sets none. */
export const DEFAULT_THRESHOLDS = [75, 50, 25];

/**
 * Stored thresholds are kept only if they are exactly three finite numbers,
 * strictly descending, each above 0 and below 100 (the same rule as the CHECK
 * on rules_config.health_thresholds). Otherwise the defaults.
 */
export function validThresholds(value: unknown): number[] {
  if (
    Array.isArray(value)
    && value.length === 3
    && value.every(n => typeof n === 'number' && Number.isFinite(n) && n > 0 && n < 100)
    && value[0] > value[1] && value[1] > value[2]
  ) {
    return [...value];
  }
  return [...DEFAULT_THRESHOLDS];
}
