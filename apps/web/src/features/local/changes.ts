import type { Message, Row } from "../../shared/message";
import { top } from "../../shared/statistics";
import { buildReport } from "./metrics";

const DAY = 86_400_000;

function period(
  rows: Message[],
  days: number,
  names: Map<string, string>,
  byId: Map<string, Message>,
  row: (m: Message) => Row,
) {
  const terms = new Map<string, number>();
  const r = buildReport(rows, names, byId, row, terms);
  const authors = new Map(r.people.map((p) => [p.id, p.count]));
  return {
    terms,
    authors,
    words: r.words,
    days,
    totals: {
      messages: r.total,
      daily: r.total / days,
      people: r.people.length,
      active: r.daily.length,
      words: r.words,
      reactions: r.reactions,
      replies: r.replies,
      median: r.medianSec,
    },
  };
}

function* keys(first: Map<string, number>, second: Map<string, number>) {
  yield* first.keys();
  for (const key of second.keys()) if (!first.has(key)) yield key;
}

export type Change = { key: string; before: number; after: number; delta: number; count: number };
// Compare the complete vocabularies, including words outside each top 100.
// Keep only the largest changes for display, without constructing a full ranking.
function shifts(a: Map<string, number>, b: Map<string, number>, left: number, right: number, scale = 1) {
  function* changes(direction: number): Iterable<Change> {
    if (!left || !right) return;
    for (const key of keys(a, b)) {
      const before = ((a.get(key) ?? 0) / left) * scale;
      const after = ((b.get(key) ?? 0) / right) * scale;
      const delta = after - before;
      if (direction * delta > 0) yield { key, before, after, delta, count: Math.abs(delta) };
    }
  }
  return { up: top(changes(1), 5), down: top(changes(-1), 5) };
}

export type Periods = { from: string; pivot: string; to: string };
export function comparePeriods(
  rows: Message[],
  dates: Periods,
  names: Map<string, string>,
  byId: Map<string, Message>,
  row: (m: Message) => Row,
) {
  const pivot = Date.parse(dates.pivot);
  const left = (pivot - Date.parse(dates.from)) / DAY;
  const right = (Date.parse(dates.to) - pivot) / DAY + 1;
  if (!(left > 0 && right > 0)) throw Error("Invalid comparison period");
  const split = rows.findIndex((m) => m.time >= pivot);
  const cut = split < 0 ? rows.length : split;
  const a = period(rows.slice(0, cut), left, names, byId, row);
  const b = period(rows.slice(cut), right, names, byId, row);
  return {
    before: a.totals,
    after: b.totals,
    authors: shifts(a.authors, b.authors, left, right),
    terms: shifts(a.terms, b.terms, a.words, b.words, 1000),
  };
}

export type Comparison = ReturnType<typeof comparePeriods>;
