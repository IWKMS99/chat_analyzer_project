import { type Source, DAY, wordsCount, rankings, wordsOf, add, moment, hour, dateKey } from "./shared";
import { medianSeconds } from "../local/metrics";
import type { Message } from "../local/parser";

export type Prize =
  | "owl"
  | "fast"
  | "podcast"
  | "novel"
  | "guest"
  | "starter"
  | "comic"
  | "photo"
  | "past"
  | "morning"
  | "stickers"
  | "attention"
  | "short"
  | "return";
function player(id: string) {
  return {
    id,
    total: 0,
    night: 0,
    voice: 0,
    texts: 0,
    characters: 0,
    starts: 0,
    laughs: 0,
    photos: 0,
    oldest: 0,
    early: 0,
    stickers: 0,
    incoming: 0,
    revivals: 0,
    delay: [] as number[],
    references: {} as Partial<Record<Prize, string>>,
  };
}
export function recognition({ chat }: Source, { year }: { year?: number }) {
  const years = new Set<number>(),
    roster = new Map<string, ReturnType<typeof player>>();
  const index = new Map<string, Message>(),
    words = new Map<string, number>(),
    hours = new Array<number>(24).fill(0);
  for (const m of chat.messages) {
    years.add(new Date(m.time).getUTCFullYear());
    if (year && new Date(m.time).getUTCFullYear() !== year) continue;
    if (!roster.has(m.person)) roster.set(m.person, player(m.person));
    index.set(m.id, m);
  }
  let start = 0,
    end = 0,
    wordCount = 0,
    reactions = 0,
    streak = 0,
    current = 0,
    prevDay = -Infinity,
    prevTime = -Infinity,
    dayCount = 0,
    voices = 0,
    seconds = 0,
    known = 0;
  let peak = 0,
    peakId = "",
    peakDay = "",
    most: Message | undefined,
    first: Message | undefined,
    last: Message | undefined;
  const days = new Map<string, number>();
  for (const m of index.values()) {
    const p = roster.get(m.person)!;
    const ref = (key: Prize) => {
      p.references[key] ??= m.id;
    };
    if (!first) {
      start = m.time;
      first = m;
    }
    end = m.time;
    last = m;
    if (!most || m.reactions > most.reactions) most = m;
    const d = Math.floor(m.time / DAY),
      hr = hour(m.time),
      day = dateKey(m.time);
    if (d !== prevDay) {
      dayCount++;
      current = d === prevDay + 1 ? current + 1 : 1;
      streak = Math.max(current, streak);
      if (hr >= 4 && hr < 10) {
        p.early++;
        ref("morning");
      }
      prevDay = d;
    }
    add(days, day);
    if (days.get(day)! > peak) {
      peak = days.get(day)!;
      peakDay = day;
      peakId = m.id;
    }
    p.total++;
    if (m.starts) {
      p.starts++;
      ref("starter");
    }
    if (prevTime !== -Infinity && m.time - prevTime >= DAY) {
      p.revivals++;
      ref("return");
    }
    prevTime = m.time;
    if (m.kind === "photo") {
      p.photos++;
      ref("photo");
    }
    if (m.kind === "voice") {
      voices++;
      if (m.seconds !== undefined) {
        p.voice += m.seconds;
        seconds += m.seconds;
        known++;
        ref("podcast");
      }
    }
    if (m.kind === "sticker") {
      p.stickers++;
      ref("stickers");
    }
    if (hr < 6) {
      p.night++;
      ref("owl");
    }
    hours[hr]++;
    reactions += m.reactions;
    if (m.text.trim()) {
      p.texts++;
      p.characters += Array.from(m.text.trim()).length;
      wordCount += wordsCount(m.text);
      for (const w of wordsOf(m.text)) if (words.size < 120000 || words.has(w)) add(words, w);
    }
    for (const part of m.breakdown || [])
      if (/😂|🤣|😆|😁/.test(part.label)) {
        p.laughs += part.count;
        ref("comic");
      }
    const target = m.replyId && index.get(m.replyId);
    if (target && target.person !== m.person && m.time >= target.time) {
      const delta = m.time - target.time;
      p.delay.push(delta);
      ref("fast");
      if (delta > p.oldest) {
        p.oldest = delta;
        p.references.past = m.id;
      }
      const original = roster.get(target.person)!;
      original.incoming++;
      original.references.attention ??= target.id;
    }
  }
  const people = [...roster.values()].sort((a, b) => b.total - a.total),
    leader = people[0];
  const awards: { key: Prize; value: number; winner: string; name: string; ties: string[]; id?: string }[] =
    [];
  const give = (key: Prize, score: (p: ReturnType<typeof player>) => number | null, low = false) => {
    const eligible = people
      .map((p) => ({ p, n: score(p) }))
      .filter((x) => x.n !== null && (x.n > 0 || key === "fast"))
      .sort((a, b) => (low ? 1 : -1) * (b.n! - a.n!));
    if (!eligible.length) return;
    const { p, n } = eligible[0];
    const winners = eligible.filter((x) => x.n === n).map((x) => chat.names.get(x.p.id) || x.p.id);
    if (people.length > 1 && winners.length === people.length) return;
    awards.push({
      key,
      value: n!,
      winner: p.id,
      name: winners[0],
      ties: winners.slice(1),
      id: p.references[key],
    });
  };
  if (people.length >= 2) {
    give("owl", (p) => p.night);
    give("fast", (p) => (p.delay.length >= 3 ? medianSeconds(p.delay) : null), true);
    give("podcast", (p) => p.voice);
    give("novel", (p) => (p.texts >= 5 ? p.characters / p.texts : null));
    give("guest", (p) => (p.total >= 5 ? p.total : null), true);
    give("starter", (p) => p.starts);
    give("comic", (p) => p.laughs);
    give("photo", (p) => p.photos);
    give("past", (p) => p.oldest / 1000);
    give("morning", (p) => p.early);
    give("stickers", (p) => p.stickers);
    give("attention", (p) => p.incoming);
    give("short", (p) => (p.texts >= 5 ? p.characters / p.texts : null), true);
    give("return", (p) => p.revivals);
  }
  return {
    years: [...years],
    start,
    end,
    first: first && moment(chat, first),
    last: last && moment(chat, last),
    most: most && moment(chat, most),
    peak,
    peakDay,
    peakId,
    streak,
    wordCount,
    reactions,
    total: index.size,
    days: dayCount,
    people: people.length,
    hours,
    peakHour: hours.indexOf(Math.max(...hours)),
    voices,
    seconds,
    known,
    terms: rankings(words, 5),
    leader: leader ? { name: chat.names.get(leader.id) || leader.id, count: leader.total } : undefined,
    awards,
  };
}
