import { fold, type Chat, type Message, type Kind } from "../../../shared/message";
import { URL as WEB_ADDRESS } from "../../../shared/statistics";
import { DAY, type Source } from "../shared";
import { quote, replies, thread } from "./replies";

export type Mode = "conversations" | "threads" | "inquiries";
export type Sort = "peak" | "longest" | "recent" | "pause" | "reactions" | "slowest";
export type Query = {
  mode: Mode;
  gap: number;
  sort: Sort;
  status: "all" | "open" | "answered";
  query?: string;
  person?: string;
  kind?: Kind | "";
  from?: string;
  to?: string;
};
export const LIST_SIZE = 8;
export const WINDOW = 10 * 60000;
export const gapMs = (minutes: number) => Math.max(1, minutes) * 60000;
const questionMark = /[?？؟]/u;
export function question(row: Message) {
  return [row.text, row.transcript].some(
    (text) => !!text && questionMark.test(text) && questionMark.test(text.replace(WEB_ADDRESS, " ")),
  );
}
function matching(q: Query, chat: Chat) {
  const author = fold(q.person?.trim() || "");
  const text = fold(q.query?.trim() || "");
  const start = q.from ? Date.parse(q.from) : -Infinity,
    end = q.to ? Date.parse(q.to) + DAY : Infinity;
  return (row: Message) =>
    row.time >= start &&
    row.time < end &&
    (!q.kind || row.kind === q.kind) &&
    (!author || fold(row.person) === author || fold(chat.names.get(row.person) ?? "").includes(author)) &&
    (!text ||
      fold(row.text).includes(text) ||
      !!(row.transcript && fold(row.transcript).includes(text)) ||
      !!row.links?.some((url) => fold(url).includes(text)));
}

interface Group {
  start: number;
  end: number;
  lead: number;
  size: number;
  peak: number;
  hot: number;
  pause: number | null;
  reactions: number;
  wait: number | null;
  answers: number;
  hit: number;
}
function episodes(chat: Chat, q: Query, match: (row: Message) => boolean) {
  const rows = chat.messages,
    gap = gapMs(q.gap);
  const result: Group[] = [];
  const graph = replies(chat);
  for (let start = 0, end = 0; start < rows.length; start = end) {
    let left = start,
      hot = start,
      peak = 0,
      reactions = 0,
      hit = -1,
      lead = start,
      score = -1;
    const pause = start === 0 ? null : rows[start].time - rows[start - 1].time;
    // The window is half-open [time,time+10 min). No artificial midnight split.
    for (; end < rows.length && (end === start || rows[end].time - rows[end - 1].time < gap); end++) {
      const row = rows[end];
      if (hit < 0 && match(row)) hit = end;
      reactions += row.reactions;
      const rank = row.text || row.transcript ? 1 + graph.answers[end] * 2 + row.reactions : 0;
      if (rank > score) {
        lead = end;
        score = rank;
      }
      while (row.time - rows[left].time >= WINDOW) left++;
      const count = end - left + 1;
      if (count > peak) {
        hot = left;
        peak = count;
      }
    }
    if (end - start < 2 || hit < 0 || (q.sort === "pause" && pause === null)) continue;
    result.push({
      start,
      end: end - 1,
      lead,
      size: end - start,
      peak,
      hot,
      pause,
      reactions,
      wait: null,
      answers: 0,
      hit,
    });
  }
  return result;
}
function chains(chat: Chat, q: Query, match: (row: Message) => boolean) {
  const rows = chat.messages,
    graph = replies(chat),
    result: Group[] = [];
  for (let i = 0; i < rows.length; i++) {
    if (q.mode === "threads") {
      if (graph.size[i] < 2) continue;
      let reactions = 0,
        hit = -1;
      for (const idx of thread(graph, i)) {
        reactions += rows[idx].reactions;
        if (hit < 0 && match(rows[idx])) hit = idx;
      }
      if (hit >= 0)
        result.push({
          start: i,
          end: graph.last[i],
          lead: i,
          size: graph.size[i],
          peak: 0,
          hot: i,
          pause: null,
          reactions,
          wait: null,
          answers: graph.answers[i],
          hit,
        });
    } else {
      if (!match(rows[i]) || !question(rows[i])) continue;
      const first = graph.firstAnswer[i];
      if ((q.status === "open" && first >= 0) || (q.status === "answered" && first < 0)) continue;
      result.push({
        start: i,
        end: i,
        lead: i,
        size: graph.size[graph.root[i]],
        peak: 0,
        hot: i,
        pause: null,
        reactions: rows[i].reactions,
        wait: first < 0 ? null : rows[first].time - rows[i].time,
        answers: graph.answers[i],
        hit: i,
      });
    }
  }
  return result;
}
function rank(g: Group, sort: Sort) {
  switch (sort) {
    case "longest":
      return g.size;
    case "recent":
      return g.end;
    case "reactions":
      return g.reactions;
    case "pause":
      return g.pause ?? -1;
    case "slowest":
      return g.wait ?? -1;
    default:
      return g.peak;
  }
}

// Keep only the last sorted result for a chat. Page changes reuse the
// numeric references, and full text only crosses the worker for the reader.
const cache = new WeakMap<Chat, { key: string; groups: Group[] }>();
export function discussions({ chat }: Source, { offset, ...q }: Query & { offset: number }) {
  const key = JSON.stringify(q);
  let saved = cache.get(chat);
  if (saved?.key !== key) {
    const match = matching(q, chat);
    const groups = q.mode === "conversations" ? episodes(chat, q, match) : chains(chat, q, match);
    groups.sort((a, b) => rank(b, q.sort) - rank(a, q.sort) || b.size - a.size || b.end - a.end);
    saved = { key, groups };
    cache.set(chat, saved);
  }
  const { groups } = saved,
    rows = chat.messages;
  const narrowed = !!(q.kind || q.person || q.query?.trim() || q.from || q.to);
  const items = groups.slice(offset, offset + LIST_SIZE).map((g) => {
    const lead = narrowed ? g.hit : g.lead,
      focus = narrowed ? g.hit : q.sort === "peak" ? g.hot : g.start;
    return {
      id: rows[g.start].id,
      focus: rows[focus].id,
      quote: quote(chat, rows[lead]),
      from: rows[g.start].time,
      to: rows[g.end].time,
      peak: g.peak,
      hot: rows[g.hot].time,
      hotId: rows[g.hot].id,
      pause: g.pause,
      size: g.size,
      reactions: g.reactions,
      answers: g.answers,
      wait: g.wait,
    };
  });
  return { items, total: groups.length };
}
export type Entry = ReturnType<typeof discussions>["items"][number];
