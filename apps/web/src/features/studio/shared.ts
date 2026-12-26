import type { Chat, Message } from "../local/parser";
import { WORD, URL, STOP_WORDS, top } from "../local/metrics";
import type { Kind } from "../local/engine";

export type Source = { chats: Chat[]; index: number; chat: Chat };
export type Moment = {
  id: string;
  time: number;
  person: string;
  name: string;
  text: string;
  kind: Kind;
  reactions: number;
  seconds?: number;
  path?: string;
  transcript?: string;
};
export type Dates = { from?: string; to?: string };
export const DAY = 86400000;
// Messages are chronological. Derive the calendar labels once per day
// instead of formatting the same date for every term of every message.
let lastDay = NaN,
  lastLabel = "",
  lastMonth = "";
export function dateKey(stamp: number) {
  const day = Math.floor(stamp / DAY);
  if (day !== lastDay) {
    lastLabel = new Date(stamp).toISOString().slice(0, 10);
    lastMonth = lastLabel.slice(0, 7);
    lastDay = day;
  }
  return lastLabel;
}
export function monthKey(stamp: number) {
  dateKey(stamp);
  return lastMonth;
}
export const hour = (stamp: number) => ((Math.floor(stamp / 3600000) % 24) + 24) % 24;
export const nameOf = (chat: Chat, id: string) => chat.names.get(id) || id;
export function moment(chat: Chat, m: Message): Moment {
  const { id, time, person, text, kind, reactions, seconds, path, transcript } = m;
  return { id, time, person, name: nameOf(chat, person), text, kind, reactions, seconds, path, transcript };
}
export const cut = (text: string, size = 116) =>
  text.length > size ? text.slice(0, size - 1).trimEnd() + "…" : text;
export function span(chat: Chat, range: Dates) {
  if (!range.from && !range.to) return chat.messages;
  const a = range.from ? Date.parse(range.from) : -Infinity,
    b = range.to ? Date.parse(range.to) + DAY : Infinity;
  return chat.messages.filter((r) => r.time >= a && r.time < b);
}
export function add(map: Map<string, number>, key: string, count = 1) {
  map.set(key, (map.get(key) || 0) + count);
}
export function rankings(map: Map<string, number>, size = 10) {
  function* items() {
    for (const [label, count] of map) yield { label, count };
  }
  return top(items(), size);
}
export const allWords = (text: string) => text.replace(URL, " ").toLowerCase().match(WORD) || [];
export const rankedWord = (s: string) => s.length > 2 && s.length <= 48 && !STOP_WORDS.has(s);
export const wordsOf = (text: string) => allWords(text).filter(rankedWord);
export const HI = /(?:добр\p{L}*\s+утр|с\s+добрым\s+утр|доброго\s+утр|добречк|good\s+morning)/iu;
export const BYE =
  /(?:спокойн\p{L}*\s+ноч|добр\p{L}*\s+ноч|сладк\p{L}*\s+сн|споки|спок[иу]ш|good\s*night|sweet dreams)/iu;
export const LOVE = /[❤♥💕💓💗💖💘💝🧡💛💚💙💜🤎🖤🤍🩷🩵🩶💞💟]/gu;
export function seeded(seed: number) {
  let state = seed >>> 0 || 1;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}
export function excerpt({ chats, index }: Source, args: { id: string; chat?: number; radius?: number }) {
  const chat = chats[args.chat ?? index],
    r = Math.max(1, Math.min(80, args.radius || 4));
  const pos = chat?.messages.findIndex((m) => m.id === args.id) ?? -1;
  if (pos < 0) return { rows: [] as Moment[], previous: false, next: false };
  return {
    rows: chat.messages.slice(Math.max(0, pos - r), pos + r + 1).map((m) => moment(chat, m)),
    previous: pos - r > 0,
    next: pos + r < chat.messages.length - 1,
  };
}
export const wordsCount = (text: string) => {
  return allWords(text).length;
};
export const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((s) => Array.from(s)[0])
    .join("")
    .toUpperCase();
export function best<T>(list: T[], value: (item: T) => number) {
  let hit: T | undefined;
  for (const x of list) if (!hit || value(x) > value(hit)) hit = x;
  return hit;
}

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
