/** A URL for a style binding: quoted, so spaces and parentheses survive; none when empty. */
export function cssUrl(url: string | null | undefined): string | null {
  return url ? `url(${JSON.stringify(url)})` : null;
}
