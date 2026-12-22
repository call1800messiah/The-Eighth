import type { Attribute } from '../shared/models/attribute';

export function combatValues(attributes: Attribute[], edition: number) {
  const values = new Map(attributes.map(a => [a.type, a.current]));
  function base(divisor: number, ...codes: string[]) {
    if (edition !== 4 || !codes.every(code => values.has(code))) return undefined;
    return Math.round(codes.reduce((sum, code) => sum + values.get(code), 0) / divisor);
  }
  const pa = values.get('pa') ?? base(5, 'in', 'ge', 'kk');
  const defaults = {
    ini: base(5, 'mu', 'mu', 'in', 'ge'),
    at: base(5, 'mu', 'ge', 'kk'),
    pa,
    fk: base(5, 'in', 'ff', 'kk'),
    au: edition === 4 && pa != null ? pa - (values.get('be') ?? 0) : undefined,
    ws: base(2, 'ko'),
    rs: undefined, be: undefined, mr: undefined, gs: undefined,
  };
  return Object.entries(defaults).map(([code, fallback]) => ({
    code, value: values.get(code) ?? fallback, calculated: !values.has(code),
  })).filter(item => item.value != null);
}
