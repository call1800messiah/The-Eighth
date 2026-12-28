/**
 * Case-insensitive substring search over some text fields of each item.
 * An empty search keeps everything. Used by the editor's mention picker, the
 * tag picker and the combat map picker.
 */
export function filterBySearch<T>(items: T[], searchText: string, fields: (keyof T)[]): T[] {
  const needle = (searchText ?? '').trim().toLowerCase();
  if (!needle) {
    return items;
  }
  return items.filter((item) => fields.some((field) => {
    const value = item[field];
    return typeof value === 'string' && value.toLowerCase().includes(needle);
  }));
}
