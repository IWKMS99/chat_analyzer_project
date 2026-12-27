import { type Source, DAY, allWords, rankings, rankedWord, add, moment, hour, dateKey } from "./shared";
import { medianSeconds } from "../../shared/statistics";
import type { Message } from "../../shared/message";

const LAUGHTER = /😂|🤣|😆|😁/; // taste-skill-ignore: Telegram reaction data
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
    longest: 0,
    shortest: Infinity,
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
    const y = Number(dateKey(m.time).slice(0, 4));
    years.add(y);
    if (year && year !== y) continue;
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
  const voiceDays = new Map<string, number>(),
    byWeekday = Array<number>(7).fill(0),
    lengths = [0, 0, 0, 0];
  const dayOfWeek = (t: number) => (((Math.floor(t / DAY) + 3) % 7) + 7) % 7;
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
    ref("guest");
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
        add(voiceDays, day, m.seconds);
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
    byWeekday[dayOfWeek(m.time)] += m.reactions;
    if (m.text.trim()) {
      p.texts++;
      const n = Array.from(m.text.trim()).length;
      p.characters += n;
      if (n > p.longest) {
        p.longest = n;
        p.references.novel = m.id;
      }
      if (n < p.shortest) {
        p.shortest = n;
        p.references.short = m.id;
      }
      const tokens = allWords(m.text),
        count = tokens.length;
      wordCount += count;
      if (count) lengths[count < 4 ? 0 : count < 11 ? 1 : count < 21 ? 2 : 3]++;
      for (const w of tokens) if (rankedWord(w) && (words.size < 120000 || words.has(w))) add(words, w);
    }
    for (const part of m.breakdown || [])
      if (LAUGHTER.test(part.label)) {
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
    if (["guest", "novel", "short", "fast"].includes(key) && eligible.length < 2) return;
    const { p, n } = eligible[0];
    const winners = eligible.filter((x) => x.n === n).map((x) => chat.names.get(x.p.id) || x.p.id);
    if (
      winners.length === people.length ||
      (["guest", "novel", "short", "fast"].includes(key) && winners.length === eligible.length)
    )
      return;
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
  // Keep the exports small even if the archive spans decades. Every bucket
  // covers the same fraction of the period, including dates without messages.
  const day0 = Math.floor(start / DAY),
    span = Math.max(1, Math.floor(end / DAY) - day0 + 1);
  const bucket = (source: Map<string, number>, max: number, activity = false) => {
    const length = Math.min(span, max),
      values = Array<number>(length).fill(0);
    for (const [day, n] of source) {
      const i = Math.floor(((Date.parse(day) / DAY - day0) * length) / span);
      if (i >= 0 && i < length) values[i] += activity ? 1 : n;
    }
    return values;
  };
  const peakHours = new Array<number>(24).fill(0);
  const peakDate = Date.parse(peakDay) / DAY;
  for (const m of index.values()) if (Math.floor(m.time / DAY) === peakDate) peakHours[hour(m.time)]++;
  return {
    span,
    daily: bucket(days, 84),
    density: bucket(days, 182, true),
    voiceDays: bucket(voiceDays, 60),
    peakHours,
    byWeekday,
    lengths,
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
    leader:
      leader && people.length > 1 && leader.total !== people[1]?.total
        ? { name: chat.names.get(leader.id) || leader.id, count: leader.total }
        : undefined,
    awards,
  };
}
