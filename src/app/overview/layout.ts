/** The grid-area names; overview.component.scss gives each block its area under the same name. */
export type OverviewArea = 'characters' | 'sessions' | 'pins' | 'quests' | 'notes';

/** Which blocks are there. */
export type OverviewBlocks = Record<OverviewArea, boolean> & {
  /** Undefined until the roles have arrived (AuthService.user$ first emits without them). */
  isGM: boolean | undefined;
};

/** CSS grid values for the Übersicht on a wide pane; below that it is one column in source order. */
export interface OverviewLayout {
  areas: string;
  columns: string;
  rows: string;
}

/** Source order, which is also the order on a narrow pane. */
const ORDER: OverviewArea[] = ['characters', 'sessions', 'pins', 'quests', 'notes'];

interface Rows { rows: string[]; sizes: string[] }

/** Two blocks side by side, or the one that is there across the row. */
function pair(left: OverviewArea | null, right: OverviewArea | null): Rows {
  const row = left && right ? `"${left} ${right}"` : left || right ? `"${left ?? right} ${left ?? right}"` : null;
  return row ? { rows: [row], sizes: ['auto'] } : { rows: [], sizes: [] };
}

/**
 * One block spanning the rows of a stack beside it. The last row takes what
 * the spanning block needs beyond the stack, so the stack has no gap; without
 * the spanning block the stack's blocks come as `alone` says.
 */
function besideStack(span: OverviewArea | null, spanLeft: boolean, stack: OverviewArea[], alone: () => Rows): Rows {
  if (!span) return alone();
  if (!stack.length) return pair(span, null);
  return {
    rows: stack.map(area => (spanLeft ? `"${span} ${area}"` : `"${area} ${span}"`)),
    sizes: stack.map((_, index) => (index === stack.length - 1 ? '1fr' : 'auto')),
  };
}

/**
 * Where the blocks stand. Pins follow the sessions. A player's blocks are half
 * columns: sessions and pins beside their characters, the quests beside the
 * notes. A GM's group takes the whole width, then sessions and pins stand
 * beside the quests.
 */
export function overviewLayout(blocks: OverviewBlocks): OverviewLayout {
  const has = (area: OverviewArea) => (blocks[area] ? area : null);
  const stack = (['sessions', 'pins'] as const).filter(area => blocks[area]);
  let parts: Rows[];
  if (blocks.isGM === undefined) {
    // Neither arrangement yet: a GM would first get the player's.
    const rows = ORDER.filter(area => blocks[area]).map(area => `"${area}"`);
    return { areas: rows.join(' ') || 'none', columns: 'minmax(0, 1fr)', rows: rows.map(() => 'auto').join(' ') || 'auto' };
  }
  if (!blocks.isGM) {
    parts = [
      besideStack(has('characters'), true, stack, () => pair(has('sessions'), has('pins'))),
      pair(has('quests'), has('notes')),
    ];
  } else {
    parts = [
      pair(has('characters'), null),
      besideStack(has('quests'), false, stack, () => {
        const rows = stack.map(area => pair(area, null));
        return { rows: rows.flatMap(part => part.rows), sizes: rows.flatMap(part => part.sizes) };
      }),
    ];
  }
  const rows = parts.flatMap(part => part.rows);
  return {
    areas: rows.length ? rows.join(' ') : 'none',
    columns: blocks.isGM ? 'minmax(0, 3fr) minmax(0, 2fr)' : 'minmax(0, 1fr) minmax(0, 1fr)',
    rows: parts.flatMap(part => part.sizes).join(' ') || 'auto',
  };
}
