import { medianSeconds } from "../../shared/statistics";
import {
  type Source,
  type Dates,
  HI,
  BYE,
  LOVE,
  DAY,
  monthKey,
  monthEntries,
  hour,
  nameOf,
  span,
  add,
  rankings,
  wordsOf,
  wordsCount,
} from "./shared";

function empty(id: string) {
  return {
    id,
    total: 0,
    questions: 0,
    goodMorning: 0,
    goodNight: 0,
    hearts: 0,
    voice: 0,
    seconds: 0,
    known: 0,
    starts: 0,
    revivals: 0,
    maxBurst: 0,
    words: 0,
    chars: 0,
    replies: 0,
    median: null as number | null,
    days: 0,
    hours: Array<number>(24).fill(0),
    terms: [] as { label: string; count: number }[],
  };
}

export function duet({ chat }: Source, args: { a: string; b: string } & Dates) {
  const ids = [args.a, args.b],
    people = ids.map(empty),
    delays: number[][] = [[], []],
    vocab = [new Map<string, number>(), new Map<string, number>()];
  const months = new Map<
    string,
    {
      month: string;
      counts: number[];
      starts: number[];
      replies: number[];
      questions: number[];
      voice: number[];
    }
  >();
  const days = [new Set<number>(), new Set<number>()];
  const rows = span(chat, args);
  const index = new Map(rows.map((r) => [r.id, r]));
  let last = -1,
    previous = -Infinity,
    burst = 0,
    longest = 0,
    breakId = "";
  for (const row of rows) {
    const i = ids.indexOf(row.person);
    if (i < 0) continue;
    const m = monthKey(row.time);
    if (!months.has(m))
      months.set(m, {
        month: m,
        counts: [0, 0],
        starts: [0, 0],
        replies: [0, 0],
        questions: [0, 0],
        voice: [0, 0],
      });
    const month = months.get(m)!;
    month.counts[i]++;
    const p = people[i];
    p.total++;
    if (row.time - previous >= 3600000) {
      p.starts++;
      month.starts[i]++;
      if (last !== -1 && row.time - previous >= DAY) {
        p.revivals++;
        if (row.time - previous > longest) {
          longest = row.time - previous;
          breakId = row.id;
        }
      }
      burst = 0;
    }
    burst = last === i ? burst + 1 : 1;
    p.maxBurst = Math.max(p.maxBurst, burst);
    p.hours[hour(row.time)]++;
    days[i].add(Math.floor(row.time / DAY));
    if (/[?？]/.test(row.text)) {
      p.questions++;
      month.questions[i]++;
    }
    if (HI.test(row.text)) p.goodMorning++;
    if (BYE.test(row.text)) p.goodNight++;
    p.hearts += row.text.match(LOVE)?.length || 0;
    if (row.kind === "voice") {
      p.voice++;
      month.voice[i]++;
      if (row.seconds !== undefined) {
        p.seconds += row.seconds;
        p.known++;
      }
    }
    p.words += wordsCount(row.text);
    p.chars += Array.from(row.text).length;
    if (vocab[i].size < 120000) for (const term of wordsOf(row.text)) add(vocab[i], term);
    const original = row.replyId ? index.get(row.replyId) : undefined;
    if (original && original.person === ids[1 - i] && original.time <= row.time) {
      delays[i].push(row.time - original.time);
      p.replies++;
      month.replies[i]++;
    }
    previous = row.time;
    last = i;
  }
  for (let i = 0; i < 2; i++) {
    const p = people[i];
    p.days = days[i].size;
    p.median = medianSeconds(delays[i]);
    const terms = new Map<string, number>();
    for (const [word, n] of vocab[i]) {
      const other = vocab[1 - i].get(word) || 0;
      if (n > 1 && n / Math.max(1, p.total) > (other / Math.max(1, people[1 - i].total)) * 1.8)
        terms.set(word, n);
    }
    p.terms = rankings(terms, 5);
  }
  const jointDays = Array.from(days[0]).filter((d) => days[1].has(d)).length;
  const overlap = people.every((p) => p.total)
    ? people[0].hours.reduce(
        (s, n, i) => s + Math.min(n / people[0].total, people[1].hours[i] / people[1].total),
        0,
      )
    : null;
  return {
    people,
    months: monthEntries(months, (month) => ({
      month,
      counts: [0, 0],
      starts: [0, 0],
      replies: [0, 0],
      questions: [0, 0],
      voice: [0, 0],
    })).map(([, data]) => data),
    jointDays,
    overlap,
    longest,
    breakId,
  };
}

export function connections({ chat }: Source, { focus, limit = 22 }: { focus?: string; limit?: number }) {
  // Keep a stable layout over time by using the same set of users for every frame.
  const totals = new Map<string, number>(),
    authors = new Map<string, string>(),
    neighbors = new Map<string, number>();
  const links = new Map<string, Map<string, number>>();
  const perMonth = new Map<string, { counts: Map<string, number>; edges: Map<string, number> }>();
  for (const row of chat.messages) {
    authors.set(row.id, row.person);
    add(totals, row.person);
  }
  const edges: { from: string; to: string; count: number; example: string }[] = [];
  for (const m of chat.messages) {
    const target = m.replyId && authors.get(m.replyId);
    if (!target || target === m.person) continue;
    if (focus === target) add(neighbors, m.person);
    if (focus === m.person) add(neighbors, target);
    if (!links.has(m.person)) links.set(m.person, new Map());
    const out = links.get(m.person)!;
    if (!out.has(target)) {
      out.set(target, edges.length);
      edges.push({ from: m.person, to: target, count: 0, example: m.id });
    }
    edges[out.get(target)!].count++;
  }
  const active = focus ? [focus, ...rankings(neighbors, limit - 1).map((x) => x.label)] : [];
  for (const { label } of rankings(totals, limit))
    if (!active.includes(label) && active.length < limit) active.push(label);
  const set = new Set(active),
    selected = edges.filter((e) => set.has(e.from) && set.has(e.to)).sort((a, b) => b.count - a.count);
  const indices = new Map(selected.map((e, i) => [e, i]));
  for (const m of chat.messages) {
    const period = monthKey(m.time);
    if (!perMonth.has(period)) perMonth.set(period, { counts: new Map(), edges: new Map() });
    const detail = perMonth.get(period)!;
    if (!set.has(m.person)) continue;
    add(detail.counts, m.person);
    const target = m.replyId && authors.get(m.replyId);
    if (!target || !set.has(target) || target === m.person) continue;
    const i = indices.get(edges[links.get(m.person)!.get(target)!]);
    if (i !== undefined) add(detail.edges, String(i));
  }
  return {
    total: totals.size,
    nodes: active.map((id) => ({ id, name: nameOf(chat, id), count: totals.get(id) || 0 })),
    edges: selected,
    frames: monthEntries(perMonth, () => ({
      counts: new Map<string, number>(),
      edges: new Map<string, number>(),
    })).map(([month, values]) => ({
      month,
      counts: active.map((id) => values.counts.get(id) || 0),
      edges: Array.from(values.edges, ([index, count]) => [Number(index), count]),
    })),
  };
}

export function compareChats({ chats }: Source, { left, right }: { left: number; right: number }) {
  return [left, right].map((i) => {
    const chat = chats[i],
      rows = chat.messages,
      days = new Set<number>();
    let reactions = 0,
      voice = 0,
      words = 0,
      replies = 0,
      media = 0,
      known = 0;
    for (const m of rows) {
      days.add(Math.floor(m.time / DAY));
      reactions += m.reactions;
      words += wordsCount(m.text);
      if (m.replyId) replies++;
      if (m.kind !== "text") media++;
      if (m.kind === "voice" && m.seconds !== undefined) {
        voice += m.seconds;
        known++;
      }
    }
    return {
      name: chat.name,
      first: rows[0]?.time,
      last: rows[rows.length - 1]?.time,
      count: rows.length,
      people: chat.names.size,
      days: days.size,
      reactions,
      voice: known ? voice : null,
      words,
      replies,
      media,
    };
  });
}
