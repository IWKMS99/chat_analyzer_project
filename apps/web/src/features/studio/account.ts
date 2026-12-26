import {
  type Source,
  DAY,
  type Dates,
  add,
  rankings,
  wordsOf,
  dateKey,
  monthKey,
  monthEntries,
  hour,
  moment,
  span,
} from "./shared";
import type { Message } from "../local/parser";
import { top, URL as URLS, STOP_WORDS } from "../local/metrics";
import type { Kind } from "../local/engine";

function domainsOf(row: Message) {
  if (!row.links?.length && !/(?:https?:\/\/|www\.|t\.me\/)/i.test(row.text)) return [];
  const addresses = [...new Set([...(row.text.match(URLS) || []), ...(row.links || [])])];
  return addresses.flatMap((s) => {
    try {
      const url = new URL(/^https?:\/\//i.test(s) ? s : "https://" + s);
      return url.hostname ? [url.hostname.replace(/^www\./, "")] : [];
    } catch {
      return [];
    }
  });
}

export function account(
  { chats }: Source,
  { year, person, sentOnly }: { year?: number; person?: string; sentOnly?: boolean },
) {
  const owners = new Set(chats.map((c) => c.owner).filter((x): x is string => !!x));
  const owner = person ?? (owners.size === 1 ? owners.values().next().value : undefined);
  const authors = new Map<string, string>();
  const profile = new Map<
    string,
    {
      id: string;
      first: number;
      last: number;
      count: number;
      chat: number;
      gap: number;
      resume?: number;
      resumeChat?: number;
    }
  >();
  const years = new Set<number>(),
    monthly = new Map<
      string,
      {
        days: Set<string>;
        people: Map<string, number>;
        created: number;
        total: number;
        sent: number;
        hours: number[];
      }
    >();
  const words = new Map<string, number>(),
    domains = new Map<string, number>(),
    volume = new Map<string, number>(),
    days = new Set<string>();
  const media = { text: 0, voice: 0, photo: 0, video: 0, file: 0, sticker: 0, other: 0 };
  let first = Infinity,
    last = -Infinity,
    total = 0,
    seconds = 0,
    known = 0,
    sent = 0,
    rawTotal = 0,
    allLast = -Infinity;
  const chatsSummary: {
    index: number;
    name: string;
    count: number;
    from: number;
    to: number;
    resume?: number;
    gap: number;
    new: boolean;
  }[] = [];
  for (const [index, chat] of chats.entries()) {
    if (!chat.messages.length) continue;
    for (const [id, label] of chat.names) authors.set(id, label);
    const duo = chat.names.size <= 2 && (!chat.mode || chat.mode === "personal_chat");
    const peer =
      duo && owner && (chat.names.has(owner) || chat.names.size === 1)
        ? [...chat.names.keys()].find((id) => id !== owner)
        : undefined;
    const started = chat.messages[0].time;
    let count = 0,
      previous = -Infinity,
      gap = 0,
      resume: number | undefined,
      from = Infinity,
      to = -Infinity;
    for (const row of chat.messages) {
      const day = dateKey(row.time),
        y = Number(day.slice(0, 4));
      years.add(y);
      const prior = previous;
      previous = row.time;
      add(volume, row.person);
      if (year && y !== year) continue;
      allLast = Math.max(allLast, row.time);
      if (prior !== -Infinity && row.time - prior > gap) {
        gap = row.time - prior;
        resume = row.time;
      }
      const month = monthKey(row.time);
      if (!monthly.has(month))
        monthly.set(month, {
          days: new Set(),
          people: new Map(),
          created: 0,
          total: 0,
          sent: 0,
          hours: new Array<number>(24).fill(0),
        });
      const m = monthly.get(month)!;
      const isSelf = owner && row.person === owner;
      rawTotal++;
      if (isSelf) {
        sent++;
        m.sent++;
      }
      const id = peer || (!isSelf ? row.person : "");
      if (id) {
        add(m.people, id);
        if (!profile.has(id))
          profile.set(id, {
            id,
            first: row.time,
            last: row.time,
            count: 0,
            chat: index,
            gap: 0,
          });
        const p = profile.get(id)!;
        p.count++;
        p.first = Math.min(p.first, row.time);
        if (row.time >= p.last) {
          p.last = row.time;
          p.chat = index;
        }
        if (duo && gap > p.gap && (!owner || peer)) {
          p.resumeChat = index;
          p.gap = gap;
          p.resume = resume;
        }
      }
      if (sentOnly && owner && !isSelf) continue;
      first = Math.min(first, row.time);
      last = Math.max(last, row.time);
      count++;
      total++;
      media[row.kind]++;
      m.total++;
      m.hours[hour(row.time)]++;
      from = Math.min(from, row.time);
      to = Math.max(to, row.time);
      days.add(day);
      m.days.add(day);
      if (row.kind === "voice" && row.seconds !== undefined) {
        seconds += row.seconds;
        known++;
      }
      for (const domain of domainsOf(row)) add(domains, domain);
      for (const term of wordsOf(row.text)) if (words.size < 200000 || words.has(term)) add(words, term);
    }
    const startedKey = monthKey(started),
      startMonth = monthly.get(startedKey);
    if (startMonth) startMonth.created++;
    if (count)
      chatsSummary.push({
        index,
        name: chat.name,
        from,
        to,
        count,
        resume,
        gap,
        new: !year || new Date(started).getUTCFullYear() === year,
      });
  }
  const members = Array.from(profile.values()).sort((a, b) => b.count - a.count);
  const labelOf = (key: string) => authors.get(key) || key;
  const periods = monthEntries(monthly, () => ({
    days: new Set<string>(),
    people: new Map<string, number>(),
    created: 0,
    total: 0,
    sent: 0,
    hours: new Array<number>(24).fill(0),
  }));
  const cumulative = new Map<string, number>();
  const frames = periods.map(([month, v]) => {
    for (const [id, count] of v.people) add(cumulative, id, count);
    const ranks = rankings(cumulative, 8).map(({ label, count }) => ({
      id: label,
      name: labelOf(label),
      count,
    }));
    const leaders = rankings(v.people, 8).map(({ label, count }) => ({
      id: label,
      name: labelOf(label),
      count,
    }));
    return {
      month,
      days: v.days.size,
      count: v.total,
      created: v.created,
      sent: v.sent,
      ranks,
      leaders,
      hours: v.hours,
    };
  });
  const candidates = rankings(volume, 500).map(({ label }) => ({ id: label, name: labelOf(label) }));
  if (owner && !candidates.some((entry) => entry.id === owner))
    candidates.unshift({ id: owner, name: labelOf(owner) });
  return {
    multipleOwners: owners.size > 1,
    years: [...years].sort((a, b) => a - b),
    owner,
    people: members.length,
    authors: candidates,
    first,
    last,
    total,
    rawTotal,
    sent,
    known,
    seconds,
    days: days.size,
    media,
    terms: rankings(words, 12),
    domains: rankings(domains, 12),
    frames,
    chats: chatsSummary.sort((a, b) => b.count - a.count),
    inactive: members
      .filter((m) => allLast - m.last >= 90 * DAY)
      .sort((a, b) => a.last - b.last)
      .slice(0, 50)
      .map((p) => ({ id: p.id, name: labelOf(p.id), last: p.last, count: p.count, chat: p.chat })),
    resumed: members
      .filter((p) => p.gap >= 30 * DAY)
      .sort((a, b) => b.gap - a.gap)
      .slice(0, 50)
      .map((p) => ({
        id: p.id,
        name: labelOf(p.id),
        gap: p.gap,
        resume: p.resume,
        chat: p.resumeChat ?? p.chat,
      })),
  };
}
const SKIP = new Set(
  "найди найти все кто где когда кто-то напомни мне меня ты мы он она тебе скинул писал писали было говорил сказал кто-нибудь будем ли передал посоветуйте давал которая рассказывал рассказывали затем про ссылку ссылки от отправил прислал какой какая который которой мы этом прошлый прошлом году год года месяц назад меня посоветовал советовал обсуждали пойдём можно что как раз очень последний good tell find please what which who send where did say show sent from me mine those some messages this chat last our we were recommended suggest suggested links".split(
    " ",
  ),
);
const aliased = [
  ["ресторан", "кафе", "ужин", "поесть", "обед", "завтрак", "кофейн", "restaurant", "dinner", "cafe"],
  ["поездк", "путешеств", "летим", "поед", "билет", "отпуск", "маршрут", "trip", "travel", "flight"],
  ["афиш", "плакат", "poster"],
  ["кино", "фильм", "сериал", "смотр", "movie", "show", "film"],
  ["книг", "книж", "чита", "роман", "book", "read"],
  ["встреч", "встрет", "сбор", "собра", "meet", "meeting"],
  ["фотограф", "фото", "альбом", "снимк", "photo", "image"],
  ["покуп", "купи", "заказ", "магазин", "buy", "store", "shop"],
  ["работ", "проект", "задач", "work", "project", "task"],
];
const stems = (text: string) =>
  text
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(
      /(?:иями|ами|ого|ыми|его|ому|ем[уы]|ить|ать|ять|лся|лась|ете|ый|ий|ой|ая|ое|ые|ых|ов|ах|ях|ам|ям|ом|ем|ие|ей|ть|у|ю|а|я|ы|и|е|о|s|ed|ing)$/u,
      "",
    );
const monthKeys = [
  "январ",
  "феврал",
  "март",
  "апрел",
  "май",
  "июн",
  "июл",
  "август",
  "сентябр",
  "октябр",
  "ноябр",
  "декабр",
];
const enMonths = [
  "january",
  "february",
  "march",
  "april",
  "may",
  "june",
  "july",
  "august",
  "september",
  "october",
  "november",
  "december",
];
export function understand(q: string) {
  const query = q.toLowerCase().trim().replace(/ё/g, "е");
  const tokens = query.match(/[\p{L}\d]+/gu) || [];
  const byMonth = (word: string) => {
    const en = enMonths.indexOf(word);
    if (en !== -1) return en;
    if (/^ма[йеяю]$/.test(word)) return 4;
    return monthKeys.findIndex(
      (key, i) => i !== 4 && word.startsWith(key) && /^(?:ь|я|а|е|ю|у|ем|ом)?$/.test(word.slice(key.length)),
    );
  };
  const month = (tokens.map(byMonth).find((n) => n >= 0) ?? -1) + 1;
  const year = query.match(/(?:^|\D)((?:19|20)\d{2})(?:\D|$)/)?.[1];
  const linkWord = (x: string) =>
    /^(?:ссылк[а-я]*|ссылок|сайт[аеуы]?|линк[аиеу]?|websites?|links?)$/u.test(x);
  const hasLinks = tokens.some(linkWord);
  const terms = tokens
    .filter(
      (x) =>
        x.length >= 2 &&
        x !== year &&
        !SKIP.has(x) &&
        !STOP_WORDS.has(x) &&
        !linkWord(x) &&
        byMonth(x) === -1,
    )
    .slice(0, 12);
  const stemsByGroup = terms.map((t) => {
    const key = stems(t);
    return [
      key.length < 3 ? t : key,
      ...(aliased.find((list) => list.some((root) => t.startsWith(root))) || []),
    ];
  });
  return { query, month, year, hasLinks, terms, stemsByGroup };
}

export function findAcross(
  { chats }: Source,
  args: {
    query: string;
    chat?: number;
    exact?: boolean;
    author?: string;
    kind?: Kind;
    offset?: number;
  } & Dates,
) {
  const parsed = understand(args.query);
  const { query, month, year, hasLinks, stemsByGroup } = parsed;
  const limit = 20,
    offset = Math.max(0, Math.min(9980, args.offset || 0));
  const who = args.author?.trim().toLowerCase().replace(/ё/g, "е");
  let total = 0;
  type Hit = { score: number; chat: number; row: Message };
  let matches: Hit[] = [];
  function rank(a: Hit, b: Hit) {
    return b.score - a.score || b.row.time - a.row.time;
  }
  for (let i = 0; i < chats.length; i++) {
    if (args.chat !== undefined && args.chat !== i) continue;
    const chat = chats[i];
    const authors = who
      ? new Set(
          [...chat.names]
            .filter(
              ([id, name]) => id.toLowerCase() === who || name.toLowerCase().replace(/ё/g, "е").includes(who),
            )
            .map(([id]) => id),
        )
      : undefined;
    if (authors && !authors.size) continue;
    for (const m of span(chat, args)) {
      if (authors && !authors.has(m.person)) continue;
      if (args.kind && args.kind !== m.kind) continue;
      const text = (m.text + " " + (m.transcript || "") + " " + (m.links?.join(" ") || ""))
        .toLowerCase()
        .replace(/ё/g, "е");
      let score = 0;
      if (args.exact) {
        if (query && !text.includes(query)) continue;
        score = 10;
      } else {
        if (year && new Date(m.time).getUTCFullYear() !== Number(year)) continue;
        if (month && new Date(m.time).getUTCMonth() !== month - 1) continue;
        if (hasLinks && !domainsOf(m).length) continue;
        if (query && text.includes(query)) score += 20;
        for (const group of stemsByGroup) {
          if (text.includes(group[0])) score += 4;
          else if (group.some((t) => text.includes(t))) score += 2;
        }
        if (!score && !year && !month && !hasLinks && query) continue;
        if (!score && stemsByGroup.length > 0) continue;
      }
      matches.push({ score, chat: i, row: m });
      total++;
      if (matches.length > offset + limit + 800) {
        matches.sort(rank);
        matches.length = offset + limit;
      }
    }
  }
  return {
    total,
    month: args.exact ? 0 : month,
    year: args.exact ? undefined : year,
    links: !args.exact && hasLinks,
    rows: matches
      .sort(rank)
      .slice(offset, offset + limit)
      .map((hit) => {
        const chat = chats[hit.chat];
        return {
          chat: hit.chat,
          room: chat.name,
          message: moment(chat, hit.row),
          links: hit.row.links?.slice(0, 5) || [],
        };
      }),
  };
}
export function voiceNotes(
  { chat }: Source,
  { query, offset, author }: { query?: string; offset?: number; author?: string },
) {
  const counts = new Map<string, number>(),
    topics = new Map<string, number>();
  const notes = chat.messages.filter((m) => m.kind === "voice" && (!author || m.person === author));
  let withLength = 0,
    withText = 0,
    totalTime = 0;
  const found: Message[] = [];
  for (const m of notes) {
    add(counts, m.person);
    if (m.seconds !== undefined) {
      withLength++;
      totalTime += m.seconds;
    }
    if (m.transcript) {
      withText++;
      for (const t of wordsOf(m.transcript)) add(topics, t);
    }
    if (!query || ((m.transcript || "") + " " + m.text).toLowerCase().includes(query.toLowerCase()))
      found.push(m);
  }
  const byDuration = top(
    notes.filter((n) => n.seconds !== undefined).map((row) => ({ row, count: row.seconds || 0 })),
    1,
  )[0];
  return {
    total: notes.length,
    totalTime,
    withLength,
    withText,
    longest: byDuration && moment(chat, byDuration.row),
    topics: rankings(topics, 8),
    counts: rankings(counts, 200).map(({ label, count }) => ({
      person: label,
      name: chat.names.get(label) || label,
      count,
    })),
    hits: found.length,
    rows: found
      .slice()
      .reverse()
      .slice(offset || 0, (offset || 0) + 20)
      .map((m) => moment(chat, m)),
  };
}
