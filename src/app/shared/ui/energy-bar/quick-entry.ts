/**
 * Quick entry for an energy: "−7" subtracts, "+3" adds, a plain "12" sets.
 * Accepts the Unicode minus and spaces after the sign; anything else is null.
 */
export function parseQuickEntry(text: string, current: number): number | null {
  // Six digits at most: anything longer is a typo, not a value.
  const match = /^\s*([+\-−]?)\s*(\d{1,6})\s*$/.exec(text);
  if (!match) {
    return null;
  }
  const value = Number(match[2]);
  if (match[1] === '+') {
    return current + value;
  }
  return match[1] ? current - value : value;
}
