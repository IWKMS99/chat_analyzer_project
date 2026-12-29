import type { Chat } from "../../../shared/message";
import type { Source } from "../shared";
import { line, replies, thread } from "./replies";
import { gapMs } from "./talks";

export type Reading = {
  chat?: number;
  id: string;
  mode: "session" | "thread" | "context" | "answers";
  gap?: number;
  focus?: string;
  offset?: number;
};
export const PAGE = 24;
type Region = { start: number; end: number; indexes?: number[] };
const cachedThread = new WeakMap<Chat, { start: number; indexes: number[] }>();
export function region(chat: Chat, pos: number, args: Reading): Region {
  const rows = chat.messages;
  if (args.mode === "answers") {
    const index = replies(chat),
      indexes = [pos];
    if (index.firstAnswer[pos] !== -1) {
      for (const i of thread(index, index.firstAnswer[pos])) {
        if (index.parent[i] === pos && rows[i].person !== rows[pos].person) indexes.push(i);
        if (indexes.length > index.answers[pos]) break;
      }
    }
    return { start: pos, end: indexes[indexes.length - 1], indexes };
  }
  if (args.mode === "thread") {
    const index = replies(chat),
      start = index.root[pos];
    let current = cachedThread.get(chat);
    if (current?.start !== start) {
      current = { start, indexes: Array.from(thread(index, start)) };
      cachedThread.set(chat, current);
    }
    return { start, end: index.last[start], indexes: current.indexes };
  }
  if (args.mode === "context") return { start: 0, end: rows.length - 1 };
  const gap = gapMs(args.gap ?? 30);
  let start = pos,
    end = pos;
  while (start > 0 && rows[start].time - rows[start - 1].time < gap) start--;
  while (end + 1 < rows.length && rows[end + 1].time - rows[end].time < gap) end++;
  return { start, end };
}

// The bar width is a time interval, including empty intervals inside the session.
// Remember the first row in each bin to jump to the original exchange.
export function activity(chat: Chat, start: number, end: number) {
  const rows = chat.messages,
    from = rows[start].time,
    elapsed = rows[end].time - from;
  if (end - start < 12 || elapsed < 60000) return [];
  const span = Math.max(60000, Math.ceil((elapsed + 1) / 48 / 60000) * 60000);
  const bins = Array.from({ length: Math.floor(elapsed / span) + 1 }, (_, i) => ({
    time: from + i * span,
    id: "",
    count: 0,
  }));
  for (let i = start; i <= end; i++) {
    const bin = bins[Math.floor((rows[i].time - from) / span)];
    if (!bin.count) bin.id = rows[i].id;
    bin.count++;
  }
  return bins;
}
export function readDiscussion({ chats, index }: Source, args: Reading) {
  const chat = chats[args.chat ?? index];
  const pos = chat ? (replies(chat).positions.get(args.id) ?? -1) : -1;
  if (pos === -1) return null;
  const { indexes, start, end } = region(chat, pos, args);
  const rows = chat.messages;
  const total = indexes?.length ?? end - start + 1;
  const at = (i: number) => (indexes ? indexes[i] : start + i);
  const focus = args.focus && args.focus !== args.id ? (replies(chat).positions.get(args.focus) ?? -1) : pos;
  const anchor = indexes ? indexes.indexOf(focus) : focus - start;
  const initial =
    anchor < 0 || anchor >= total
      ? 0
      : args.mode === "context"
        ? Math.max(0, Math.min(anchor - Math.floor(PAGE / 2), total - PAGE))
        : Math.floor(anchor / PAGE) * PAGE;
  const offset = Math.min(Math.max(0, args.offset ?? initial), Math.floor((total - 1) / PAGE) * PAGE);
  const page = [];
  for (let i = offset; i < Math.min(total, offset + PAGE); i++) page.push(line(chat, at(i)));
  const graph = replies(chat);
  const first = graph.firstAnswer[pos];
  return {
    rows: page,
    offset,
    total,
    bins: args.mode === "session" ? activity(chat, start, end) : [],
    focus: rows[at(Math.max(0, anchor < total ? anchor : 0))].id,
    threadSize: graph.size[graph.root[pos]],
    from: rows[start].time,
    to: rows[end].time,
    answerId: first >= 0 ? rows[first].id : undefined,
  };
}
