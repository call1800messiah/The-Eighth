export interface DiceTerm {
  /** Negative for a subtracted term. */
  count: number;
  sides: number;
}

export interface DiceExpression {
  dice: DiceTerm[];
  modifier: number;
}

const TERM = /^(\d*)[wd](\d+)$|^(\d+)$/;

/**
 * Parses `16+1W6`, `2W6+6`, `1d20-2`, `W6`, `12`. W and d are the same, case
 * and spaces do not matter. Returns null for anything else.
 */
export function parseDice(input: string): DiceExpression | null {
  const text = (input ?? '').replace(/\s+/g, '').toLowerCase();
  if (!text) return null;

  const parts = text.split(/(?=[+-])/);
  const result: DiceExpression = { dice: [], modifier: 0 };
  for (const part of parts) {
    const sign = part.startsWith('-') ? -1 : 1;
    const body = part.replace(/^[+-]/, '');
    const match = TERM.exec(body);
    if (!match) return null;
    if (match[3] !== undefined) {
      result.modifier += sign * Number(match[3]);
    } else {
      const count = match[1] === '' ? 1 : Number(match[1]);
      const sides = Number(match[2]);
      if (count < 1 || sides < 1) return null;
      result.dice.push({ count: sign * count, sides });
    }
  }
  return result;
}

export function isDice(input: unknown): boolean {
  return typeof input === 'string' && parseDice(input) !== null;
}

/** Dice first, then the modifier: `1W6+16`. */
export function formatDice(expression: DiceExpression, letter: 'W' | 'd' = 'W'): string {
  let out = '';
  for (const { count, sides } of expression.dice) {
    out += (count < 0 ? '-' : out ? '+' : '') + Math.abs(count) + letter + sides;
  }
  const { modifier } = expression;
  if (modifier !== 0 || !out) {
    out += (modifier < 0 ? '-' : out ? '+' : '') + Math.abs(modifier);
  }
  return out;
}
