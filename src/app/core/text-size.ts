/** The root font size a user can pick, in px (users.text_size, migration 042). */
export type TextSize = 16 | 18;

const KEY = 'text-size';

export function isTextSize(value: unknown): value is TextSize {
  return value === 16 || value === 18;
}

/** The size this device used last; undefined when it has none. */
export function cachedTextSize(): TextSize | undefined {
  try {
    const size = Number(localStorage.getItem(KEY));
    return isTextSize(size) ? size : undefined;
  } catch {
    return undefined;
  }
}

export function cacheTextSize(size: TextSize): void {
  try {
    localStorage.setItem(KEY, String(size));
  } catch {
    // Private mode: the size comes with the user row after login.
  }
}

/** 18 px is the stylesheet's default (--base-default). */
export function applyTextSize(size: TextSize | undefined): void {
  document.documentElement.style.fontSize = size === 16 ? '16px' : '';
}
