export const cut = (text: string, size = 116) =>
  text.length > size ? text.slice(0, size - 1).trimEnd() + "…" : text;

// An inactive month occupies the same amount of space as an active one.
// Preserve sparse data for malformed date ranges spanning centuries.
export function monthEntries<T>(items: Map<string, T>, empty: (month: string) => T): Array<[string, T]> {
  const ordered = [...items.entries()].sort(([a], [b]) => a.localeCompare(b));
  if (ordered.length < 2) return ordered;
  const ordinal = (month: string) => Number(month.slice(0, 4)) * 12 + Number(month.slice(5)) - 1;
  const start = ordinal(ordered[0][0]),
    end = ordinal(ordered[ordered.length - 1][0]);
  if (end - start > 600 || end < start || !Number.isFinite(end - start)) return ordered;
  const out: Array<[string, T]> = [];
  for (let i = start; i <= end; i++) {
    const key = String(Math.floor(i / 12)).padStart(4, "0") + "-" + String(101 + (i % 12)).slice(1);
    out.push([key, items.get(key) ?? empty(key)]);
  }
  return out;
}
