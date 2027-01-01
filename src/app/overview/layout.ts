/** The grid-area names; overview.component.scss gives each block its area under the same name. */
export type OverviewArea = 'characters' | 'sessions' | 'quests' | 'side';

export interface OverviewBlocks {
  /** Undefined until the roles have arrived (AuthService.user$ first emits without them). */
  isGM: boolean | undefined;
  characters: boolean;
  sessions: boolean;
  quests: boolean;
  /** Pins, and for a player the notes. */
  side: boolean;
}

/** CSS grid values for the Übersicht on a wide pane; below that it is one column in source order. */
export interface OverviewLayout {
  areas: string;
  columns: string;
  rows: string;
}

/** Two blocks side by side, or the one that is there across the row. */
const pair = (left: OverviewArea | null, right: OverviewArea | null): string | null =>
  left && right ? `"${left} ${right}"` : left || right ? `"${left ?? right} ${left ?? right}"` : null;

/**
 * Where the blocks stand. A player's are half columns: their characters beside
 * the sessions, the quests beside pins and notes. A GM's group takes the whole
 * width, then the sessions stand beside a stack of quests and pins; the last
 * row takes what the sessions need beyond that stack, so it has no gap.
 */
export function overviewLayout(blocks: OverviewBlocks): OverviewLayout {
  const has = (area: OverviewArea) => (blocks[area] ? area : null);
  if (blocks.isGM === undefined) {
    // Neither arrangement yet: a GM would first get the player's.
    const rows = (['characters', 'sessions', 'quests', 'side'] as const).filter(area => blocks[area]).map(area => `"${area}"`);
    return { areas: rows.join(' ') || 'none', columns: 'minmax(0, 1fr)', rows: rows.map(() => 'auto').join(' ') || 'auto' };
  }
  let rows: string[];
  let sizes: string[];
  if (!blocks.isGM) {
    rows = [pair(has('characters'), has('sessions')), pair(has('quests'), has('side'))].filter(row => row !== null);
    sizes = rows.map(() => 'auto');
  } else {
    const stack = (['quests', 'side'] as const).filter(area => blocks[area]);
    const below = blocks.sessions
      ? (stack.length ? stack.map(area => `"sessions ${area}"`) : ['"sessions sessions"'])
      : stack.map(area => `"${area} ${area}"`);
    rows = [...(blocks.characters ? ['"characters characters"'] : []), ...below];
    sizes = rows.map((_, index) => blocks.sessions && stack.length && index === rows.length - 1 ? '1fr' : 'auto');
  }
  return {
    areas: rows.length ? rows.join(' ') : 'none',
    columns: blocks.isGM ? 'minmax(0, 3fr) minmax(0, 2fr)' : 'minmax(0, 1fr) minmax(0, 1fr)',
    rows: sizes.join(' ') || 'auto',
  };
}
