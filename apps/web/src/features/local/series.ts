import { dayCount, shiftDay, isoDay } from "../../shared/ui";
import type { Report } from "./engine";

export type Bucket = "day" | "week" | "month" | "year";
export type Point = { from: string; to: string; count: number };

/** Calendar-aligned buckets with inclusive bounds, including quiet days. */
export function timeline(daily: Report["daily"], from: string, to: string, bucket: Bucket) {
  const result: Point[] = [];
  let cursor = from,
    i = 0;
  while (cursor <= to) {
    const d = new Date(cursor);
    const next =
      bucket === "year"
        ? isoDay(Date.UTC(d.getUTCFullYear() + 1, 0, 1))
        : bucket === "month"
          ? isoDay(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1))
          : shiftDay(cursor, bucket === "week" ? 7 - ((d.getUTCDay() + 6) % 7) : 1);
    const last = next <= cursor || next > to;
    const end = last ? to : shiftDay(next, -1);
    let count = 0;
    while (i < daily.length && daily[i].day <= end) {
      if (daily[i].day >= cursor) count += daily[i].count;
      i++;
    }
    result.push({ from: cursor, to: end, count });
    if (last) break;
    cursor = next;
  }
  return result;
}
export function defaultBucket(from: string, to: string): Bucket {
  const n = dayCount(from, to);
  return n > 365 * 9 ? "year" : n > 560 ? "month" : n > 110 ? "week" : "day";
}
export function ticks(max: number) {
  const base = Math.pow(10, Math.floor(Math.log10(Math.max(max, 1) / 4)));
  const step = Math.max(
    1,
    [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10, 12]
      .map((n) => n * base)
      .find((n) => n > max / 4 && Number.isInteger(n)) || Math.ceil(max / 4),
  );
  return Array.from({ length: Math.max(3, Math.floor(max / step) + 2) }, (_, i) => i * step);
}
