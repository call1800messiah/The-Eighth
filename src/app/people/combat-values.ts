import { parseDice, type Stats } from '@the-eighth/stat-blocks';
import type { Attribute } from '../shared/models/attribute';

/**
 * The combat bases of a person. Initiative is a number to add 1W6 to, or the
 * whole dice expression an NPC made from an enemy keeps in combat_stats.
 */
export function combatValues(attributes: Attribute[], edition: number, combatStats?: Stats | null) {
  const values = new Map<string, number | string>(attributes.map(a => [a.type, a.current]));
  const ini = combatStats?.['ini'];
  if (!values.has('ini') && typeof ini === 'string' && parseDice(ini)) values.set('ini', ini);
  const number = (code: string) => values.get(code) as number | undefined;
  function base(divisor: number, ...codes: string[]) {
    if (edition !== 4 || !codes.every(code => values.has(code))) return undefined;
    return Math.round(codes.reduce((sum, code) => sum + number(code), 0) / divisor);
  }
  const pa = number('pa') ?? base(5, 'in', 'ge', 'kk');
  const defaults = {
    ini: base(5, 'mu', 'mu', 'in', 'ge'),
    at: base(5, 'mu', 'ge', 'kk'),
    pa,
    fk: base(5, 'in', 'ff', 'kk'),
    au: edition === 4 && pa != null ? pa - (number('be') ?? 0) : undefined,
    ws: base(2, 'ko'),
    rs: undefined, be: undefined, mr: undefined, gs: undefined,
  };
  return Object.entries(defaults).map(([code, fallback]) => ({
    code, value: values.get(code) ?? fallback, calculated: !values.has(code),
  })).filter(item => item.value != null);
}
