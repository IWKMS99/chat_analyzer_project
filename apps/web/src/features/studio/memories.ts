import { fold } from "../../shared/message";
import type { Message } from "../../shared/message";
import {
  type Source,
  DAY,
  HI,
  BYE,
  LOVE,
  moment,
  add,
  rankings,
  seeded,
  dateKey,
  hour,
  monthKey,
  wordsOf,
} from "./shared";
import { STOP_WORDS, URL } from "../../shared/statistics";

export type Milestone =
  | "first"
  | "photo"
  | "voice"
  | "morning"
  | "night"
  | "heart"
  | "return"
  | "peak"
  | "reaction"
  | "daily"
  | "last";
export function calendar({ chat }: Source, _: Record<string, never>) {
  const days = new Map<
    string,
    { day: string; count: number; first: string; sum: number; top: string; high: number }
  >();
  const events = new Map<Milestone, Message>();
  const rows = chat.messages;
  let gap = 0,
    peak = 0,
    best = 0,
    last = -Infinity,
    streak = 0,
    run = 0;
  let d = "";
  events.set("first", rows[0]);
  for (const row of rows) {
    const day = dateKey(row.time);
    if (d !== day) {
      run = Date.parse(day) === Date.parse(d) + DAY ? run + 1 : 1;
      if (run > streak) {
        streak = run;
        if (streak === 7) events.set("daily", row);
      }
      days.set(day, { day, count: 0, first: row.id, sum: 0, top: row.id, high: 0 });
      d = day;
    }
    const current = days.get(day)!;
    current.count++;
    current.sum += row.reactions;
    if (row.reactions > current.high) {
      current.top = row.id;
      current.high = row.reactions;
    }
    if (current.count > peak) {
      peak = current.count;
      events.set("peak", row);
    }
    if (row.reactions > best) {
      best = row.reactions;
      events.set("reaction", row);
    }
    if (!events.has("photo") && row.kind === "photo") events.set("photo", row);
    if (!events.has("voice") && row.kind === "voice") events.set("voice", row);
    if (!events.has("morning") && HI.test(row.text)) events.set("morning", row);
    if (!events.has("night") && BYE.test(row.text)) events.set("night", row);
    if (!events.has("heart") && LOVE.test(row.text)) events.set("heart", row);
    LOVE.lastIndex = 0;
    if (Number.isFinite(last) && row.time - last >= DAY && row.time - last > gap) {
      gap = row.time - last;
      events.set("return", row);
    }
    last = row.time;
  }
  events.set("last", rows[rows.length - 1]);
  return {
    days: [...days.values()],
    gap,
    peak,
    streak,
    events: Array.from(events, ([key, message]) => ({ key, message: moment(chat, message) })).sort(
      (a, b) => a.message.time - b.message.time,
    ),
  };
}
function lowerBound(messages: Message[], stamp: number) {
  let from = 0,
    to = messages.length;
  while (from < to) {
    const i = Math.floor((from + to) / 2);
    if (messages[i].time < stamp) from = i + 1;
    else to = i;
  }
  return from;
}
export function remember(
  { chat }: Source,
  { day, offset = 0, random, week }: { day?: string; offset?: number; random?: number; week?: boolean },
) {
  const messages = chat.messages;
  if (random !== undefined) {
    // Choose a contiguous five-line excerpt, even when there are no reactions.
    const roll = seeded(random),
      pivot = Math.floor(roll() * messages.length);
    let left = pivot,
      right = pivot + 1;
    const current = dateKey(messages[pivot].time);
    while (left > 0 && pivot - left < 2 && dateKey(messages[left - 1].time) === current) left--;
    while (right < messages.length && right - left < 5 && dateKey(messages[right].time) === current) right++;
    while (left > 0 && right - left < 5 && dateKey(messages[left - 1].time) === current) left--;
    return {
      total: right - left,
      rows: messages.slice(left, right).map((r) => moment(chat, r)),
      terms: [],
      pivot: messages[pivot].id,
    };
  }
  const date = Date.parse(day || dateKey(messages[0].time));
  const rows = messages.slice(lowerBound(messages, date), lowerBound(messages, date + (week ? 7 : 1) * DAY));
  const words = new Map<string, number>();
  for (const row of rows) for (const word of wordsOf(row.text)) add(words, word);
  return {
    total: rows.length,
    rows: rows.slice(offset, offset + 25).map((row) => moment(chat, row)),
    terms: rankings(words, 5),
    pivot: "",
  };
}
export type SectionKey = "start" | "afterHours" | "ritual" | "popular" | "again" | "moments" | "album";
export function book({ chat }: Source, { saved }: { saved: string[] }) {
  const days = new Map<string, number>(),
    nights = new Map<string, number>(),
    rows = chat.messages;
  const sections: { key: SectionKey; lines: ReturnType<typeof moment>[]; stat?: number }[] = [];
  const picked = new Set<string>(saved);
  function include(key: SectionKey, lines: Message[], stat?: number) {
    const seen = new Set<string>();
    const unique = lines.filter((m) => {
      const text = m.text.trim().toLowerCase();
      if (picked.has(m.id) || (text && seen.has(text))) return false;
      if (text) seen.add(text);
      return true;
    });
    if (!unique.length) return;
    unique.forEach((m) => picked.add(m.id));
    sections.push({ key, lines: unique.map((m) => moment(chat, m)), stat });
  }
  let most: Message | undefined,
    longest = 0,
    after = 0;
  const greetings: Message[] = [],
    photos: Message[] = [];
  for (let i = 0; i < rows.length; i++) {
    const m = rows[i];
    add(days, dateKey(m.time));
    const h = hour(m.time);
    if (h >= 23 || h < 6) add(nights, dateKey(m.time - 6 * 3600000));
    if (!most || most.reactions < m.reactions) most = m;
    if (i && m.time - rows[i - 1].time > longest) {
      longest = m.time - rows[i - 1].time;
      after = i;
    }
    if (HI.test(m.text) || BYE.test(m.text)) greetings.push(m);
    if (m.kind === "photo" && m.path) photos.push(m);
  }
  const sample = (list: Message[], length: number) =>
    list.length <= length
      ? list
      : Array.from({ length }, (_, i) => list[Math.floor((i * (list.length - 1)) / (length - 1))]);
  const lines = rows.filter((row) => row.text.trim() && !picked.has(row.id));
  const night = rankings(nights, 1)[0],
    peak = rankings(days, 1)[0];
  const selected = new Set(saved);
  include("start", (lines.length ? lines : rows).slice(0, 4));
  if (night)
    include(
      "afterHours",
      lines
        .filter(
          (m) => (hour(m.time) >= 23 || hour(m.time) < 6) && dateKey(m.time - 6 * 3600000) === night.label,
        )
        .slice(0, 5),
      night.count,
    );
  if (greetings.length > 1) {
    const distinct = new Map<string, Message>();
    for (const m of greetings)
      if (!picked.has(m.id) && !distinct.has(m.text.toLowerCase())) distinct.set(m.text.toLowerCase(), m);
    if (distinct.size > 1) include("ritual", sample([...distinct.values()], 4), greetings.length);
  }
  const best = lines.filter((m) => dateKey(m.time) === peak.label);
  include("popular", sample(best, 4), peak.count);
  if (longest >= DAY) include("again", rows.slice(after, after + 3), Math.floor(longest / DAY));
  const favorites = rows.filter((m) => selected.has(m.id));
  if (!favorites.length && most?.reactions) include("moments", [most], most.reactions);
  if (favorites.length) sections.push({ key: "moments", lines: favorites.map((m) => moment(chat, m)) });
  if (photos.length) include("album", sample(photos, 6));
  return {
    sections,
    dates: days.size,
    first: rows[0].time,
    last: rows[rows.length - 1].time,
    total: rows.length,
  };
}
export function highlight({ chat }: Source, { ids }: { ids: string[] }) {
  const set = new Set(ids);
  return chat.messages.filter((m) => set.has(m.id)).map((m) => moment(chat, m));
}
export function sayings({ chat }: Source, { phrase, author }: { phrase?: string; author?: string }) {
  const exact = phrase?.trim().toLowerCase().slice(0, 128);
  const search = fold(exact ?? "");
  // Candidate selection is bounded. Recount each selected n-gram exactly on the full export.
  const candidates = new Map<string, number>();
  const limit = 24000;
  const dangling = new Set(
    "в во с со к ко у от о на не по из за без но для до перед под над про об обо чтобы и а или что как при самый как бы это тут где куда уже же the a an for of in and or is to at from by my your with".split(
      " ",
    ),
  );
  const prefix = new Set("у в во с со к ко на по за без для до перед под над про у из от".split(" "));
  const cache = new Map<string, Map<string, boolean>>();
  const sentence = (words: string[]) => {
    const key = words.length <= 18 ? words.join(" ") : "";
    const cached = key && cache.get(key);
    if (cached) return cached;
    const found = new Map<string, boolean>();
    const addPiece = (s: string, whole = false) => {
      if (!found.get(s)) found.set(s, whole);
    };
    for (let i = 0; i < words.length; i++) {
      const w = words[i];
      if (w.length >= 3 && w.length <= 36 && !STOP_WORDS.has(w) && !dangling.has(w))
        addPiece(w, words.length === 1);
      if (dangling.has(w)) continue;
      for (let j = i - 1; j >= Math.max(0, i - 2); j--) {
        if (dangling.has(words[j]) || words[j].length < 2) continue;
        const start = j > 0 && prefix.has(words[j - 1]) ? j - 1 : j;
        const term = words.slice(start, i + 1).join(" ");
        if (term.length >= 7 && term.length <= 55) addPiece(term, start === 0 && i === words.length - 1);
      }
    }
    if (words.length > 1 && words.length <= 6 && !dangling.has(words[words.length - 1])) {
      const term = words.join(" ");
      if (term.length >= 6 && term.length <= 55) addPiece(term, true);
    }
    if (key && key.length <= 180 && cache.size < 2800) cache.set(key, found);
    return found;
  };
  const none = new Map<string, boolean>();
  const pieces = (text: string) => {
    let result: Map<string, boolean> | undefined,
      shared = false;
    for (const part of text
      .replace(URL, ".")
      .toLowerCase()
      .split(/[!?.;:\n…]+/u)) {
      const words = part.match(/\p{L}[\p{L}\p{M}\p{N}]*(?:[-'’]\p{L}[\p{L}\p{M}\p{N}]*)*/gu);
      if (!words) continue;
      const items = sentence(words);
      if (!result) {
        result = items;
        shared = true;
        continue;
      }
      if (shared) {
        result = new Map(result);
        shared = false;
      }
      for (const [term, whole] of items) if (!result.get(term)) result.set(term, whole);
    }
    return result || none;
  };
  const latest = chat.messages[chat.messages.length - 1].time;
  if (!exact) {
    for (const m of chat.messages) {
      if (author && m.person !== author) continue;
      for (const term of pieces(m.text).keys()) {
        if (candidates.size >= limit && !candidates.has(term)) {
          for (const [k, value] of candidates) {
            if (value === 1) candidates.delete(k);
            else candidates.set(k, value - 1);
          }
        } else add(candidates, term);
      }
    }
  }
  const hot = new Set(
    exact
      ? [exact]
      : rankings(candidates, 1000)
          .filter((x) => x.count > 1)
          .map((x) => x.label),
  );
  type Data = {
    term: string;
    first: Message;
    last: number;
    lastId: string;
    whole: number;
    count: number;
    gap: number;
    reappeared?: string;
    adopted: Map<string, { id: string; time: number; count: number }>;
    months: Map<string, number>;
  };
  const stats = new Map<string, Data>();
  const token = exact?.match(/^[\p{L}\p{N}_-]+$/u);
  for (const row of chat.messages) {
    const fields = exact
      ? (
          token
            ? fold(row.text)
                .match(/[\p{L}\p{N}_-]+/gu)
                ?.includes(search)
            : fold(row.text).includes(search)
        )
        ? [exact]
        : []
      : pieces(row.text);
    if (fields instanceof Map ? !fields.size : !fields.length) continue;
    const month = monthKey(row.time);
    for (const term of fields instanceof Map ? fields.keys() : new Set(fields)) {
      if (!hot.has(term)) continue;
      if (!stats.has(term))
        stats.set(term, {
          term,
          first: row,
          last: row.time,
          lastId: row.id,
          whole: 0,
          gap: 0,
          count: 0,
          adopted: new Map(),
          months: new Map(),
        });
      const d = stats.get(term)!;
      d.count++;
      if (fields instanceof Map && fields.get(term)) d.whole++;
      d.lastId = row.id;
      if (row.time - d.last > d.gap) {
        d.gap = row.time - d.last;
        d.reappeared = row.id;
      }
      d.last = row.time;
      if (!d.adopted.has(row.person)) d.adopted.set(row.person, { id: row.id, time: row.time, count: 0 });
      d.adopted.get(row.person)!.count++;
      add(d.months, month);
    }
  }
  // A near-identical count for "coffee before" and "coffee before the trip"
  // is evidence of the longer recurring phrase. Keep singles for the word list.
  const fragments = new Set<string>();
  if (!exact)
    for (const { term, count } of stats.values()) {
      const words = term.split(" ");
      for (let start = 0; start < words.length - 1; start++)
        for (let end = start + 2; end <= words.length; end++) {
          const sub = words.slice(start, end).join(" ");
          const uses = stats.get(sub)?.count;
          if (sub !== term && uses && count >= uses * 0.78) fragments.add(sub);
        }
    }
  return Array.from(stats.values())
    .filter((v) => !fragments.has(v.term) && (!author || v.adopted.has(author)))
    .map((v) => {
      const monthly = Array.from(v.months, ([month, count]) => ({ month, count }));
      const peak = rankings(v.months, 1)[0];
      return {
        term: v.term,
        whole: v.whole,
        lastId: v.lastId,
        first: moment(chat, v.first),
        last: v.last,
        count: v.count,
        people: v.adopted.size,
        gap: Math.floor(v.gap / DAY),
        returnId: v.reappeared,
        quiet: Math.floor((latest - v.last) / DAY),
        monthly,
        peak: peak.label,
        above: peak.count,
        adopted: Array.from(v.adopted, ([person, item]) => ({
          person,
          name: chat.names.get(person) || person,
          ...item,
        })).slice(0, 60),
      };
    })
    .sort((a, b) => b.count - a.count);
}
