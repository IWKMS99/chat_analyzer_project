import { fold } from "../../shared/message";
import type { Filters, Frequency, Person, Report, Row } from "./engine";
import { ImportError, type Message } from "./parser";

const DAY = 86_400_000;
const weekday = (time: number) => (((Math.floor(time / DAY) + 3) % 7) + 7) % 7;
const hour = (time: number) => ((Math.floor(time / 3_600_000) % 24) + 24) % 24;

// Word totals include short/function words. The ranking excludes common
// Russian and English function words and long identifiers. Never split links
// into spurious terms like "https", "com" or a URL's query parameters.
export const STOP_WORDS = new Set(
  (
    "и а но или что чтобы как так тут это этот эта эти его её ее их нас мне меня тебе тебя " +
    "уже для тоже есть если вот ещё еще про при быть было был была где когда там кто чего " +
    "кто-то просто тогда все всё они мы вы он она без над под вам нам чем из по на не " +
    "the and for are you that with this from not have was but they your can will our " +
    "there about just what when how who would were has had him her into out it's i'm"
  ).split(" "),
);
export const WORD = /\p{L}[\p{L}\p{M}\p{Nd}]*(?:[-'’]\p{L}[\p{L}\p{M}\p{Nd}]*)*/gu;
export const URL = /(?:https?:\/\/|www\.|t\.me\/)\S+/giu;
// Emoji sequences can span several code points (flags, keycaps, skin tones,
// family groups, etc.). Count one complete sequence per occurrence.
export const EMOJI =
  /\p{Regional_Indicator}{2}|[#*0-9]\uFE0F?\u20E3|\p{Extended_Pictographic}\uFE0F?\p{Emoji_Modifier}?(?:\u200D\p{Extended_Pictographic}\uFE0F?\p{Emoji_Modifier}?)*(?:[\u{E0020}-\u{E007E}]+\u{E007F})?/gu;

export function tokens(text: string) {
  return text.replace(URL, " ").toLowerCase().matchAll(WORD);
}

function containsWord(text: string, word: string) {
  for (const [term] of tokens(text)) if (term === word) return true;
  return false;
}

export function matches(filters: Filters) {
  const { person, kind, weekday: day, hour: clock } = filters;
  const from = filters.from ? Date.parse(filters.from) : -Infinity;
  const before = filters.to ? Date.parse(filters.to) + DAY : Infinity;
  const query = fold(filters.query?.trim() ?? "");
  const word = filters.word?.trim().toLowerCase();
  return (row: Message) =>
    row.time >= from &&
    row.time < before &&
    (!person || row.person === person) &&
    (!kind || row.kind === kind) &&
    (day === undefined || weekday(row.time) === day) &&
    (clock === undefined || hour(row.time) === clock) &&
    (!query ||
      fold(row.text).includes(query) ||
      !!(row.transcript && fold(row.transcript).includes(query)) ||
      !!row.links?.some((link) => fold(link).includes(query))) &&
    (!word || containsWord(row.text, word)) &&
    (!filters.withWords || filters.withWords.every((w) => containsWord(row.text, w))) &&
    (!filters.emoji || row.text.match(EMOJI)?.includes(filters.emoji) === true);
}

export function medianSeconds(values: number[]) {
  if (!values.length) return null;
  values.sort((a, b) => a - b);
  const left = Math.floor((values.length - 1) / 2);
  const right = Math.floor(values.length / 2);
  return (values[left] + values[right]) / 2000;
}

// Keep only the head of long rankings, preserving source order for ties.
export function top<T extends { count: number }>(items: Iterable<T>, size: number): T[] {
  const leaders: T[] = [];
  for (const item of items) {
    if (leaders.length === size && item.count <= leaders[size - 1].count) continue;
    let pos = leaders.length;
    while (pos > 0 && leaders[pos - 1].count < item.count) pos--;
    leaders.splice(pos, 0, item);
    if (leaders.length > size) leaders.pop();
  }
  return leaders;
}

function* frequencies(counts: Map<string, number>): Iterable<Frequency> {
  for (const [label, count] of counts) yield { label, count };
}

function increment(counts: Map<string, number>, key: string, amount = 1) {
  counts.set(key, (counts.get(key) ?? 0) + amount);
  // Fail visibly rather than returning approximate or silently truncated counts.
  if (counts.size > 1_000_000) throw new ImportError("too_large");
}

type Links = Map<string, Map<string, number>>;
function* pairs(links: Links) {
  for (const [source, targets] of links) {
    for (const [target, count] of targets) yield { source, target, count };
  }
}

function* reacted(rows: Message[]) {
  for (const row of rows) {
    if (row.reactions) yield { row, count: row.reactions };
  }
}

export function buildReport(
  rows: Message[],
  names: Map<string, string>,
  byId: Map<string, Message>,
  publicRow: (message: Message) => Row,
): Report {
  const terms = new Map<string, number>();
  const emoji = new Map<string, number>();
  const reactionTypes = new Map<string, number>();
  const people = new Map<string, Person>();
  const links: Links = new Map();
  const gaps = new Map<string, number[]>();
  const allGaps: number[] = [];
  const daily: Report["daily"] = [];
  const heat: number[][] = Array.from({ length: 7 }, () => Array(24).fill(0));
  const kinds: Report["kinds"] = { text: 0, photo: 0, video: 0, voice: 0, sticker: 0, file: 0, other: 0 };
  let lastDay = -Infinity;
  let run = 0;
  let streak = 0;
  let words = 0;
  let reactions = 0;
  let replies = 0;

  for (const message of rows) {
    const { person, time, kind, text, replyId } = message;
    const day = Math.floor(time / DAY);
    if (day !== lastDay) {
      daily.push({ day: new Date(time).toISOString().slice(0, 10), count: 0 });
      run = lastDay === day - 1 ? run + 1 : 1;
      streak = Math.max(streak, run);
      lastDay = day;
    }
    daily[daily.length - 1].count++;
    heat[weekday(time)][hour(time)]++;
    kinds[kind]++;
    let author = people.get(person);
    if (!author) {
      author = {
        id: person,
        name: names.get(person) ?? person,
        count: 0,
        words: 0,
        reactions: 0,
        replies: 0,
        medianSec: null,
        media: 0,
        starts: 0,
      };
      people.set(person, author);
    }
    author.count++;
    if (kind !== "text") author.media++;
    if (message.starts) author.starts++;
    reactions += message.reactions;
    author.reactions += message.reactions;
    if (message.breakdown) {
      for (const part of message.breakdown) increment(reactionTypes, part.label, part.count);
    }

    // Reply counts include explicit references even to a missing message.
    // Pairs and elapsed time require a known target from another person.
    if (replyId) {
      author.replies++;
      replies++;
      const target = byId.get(replyId);
      if (target && target.person !== person && time >= target.time) {
        const delay = time - target.time;
        allGaps.push(delay);
        if (!gaps.has(person)) gaps.set(person, []);
        gaps.get(person)!.push(delay);
        if (!links.has(person)) links.set(person, new Map());
        increment(links.get(person)!, target.person);
      }
    }
    if (text) {
      for (const [word] of tokens(text)) {
        words++;
        author.words++;
        if (word.length >= 3 && word.length <= 64 && !STOP_WORDS.has(word)) increment(terms, word);
      }
      for (const [symbol] of text.matchAll(EMOJI)) increment(emoji, symbol);
    }
  }
  for (const [id, values] of gaps) people.get(id)!.medianSec = medianSeconds(values);
  return {
    total: rows.length,
    words,
    reactions,
    replies,
    streak,
    daily,
    heat,
    kinds,
    medianSec: medianSeconds(allGaps),
    people: Array.from(people.values()).sort((a, b) => b.count - a.count),
    terms: top(frequencies(terms), 100),
    emojis: top(frequencies(emoji), 100),
    reactionTypes: top(frequencies(reactionTypes), 100),
    pairs: top(pairs(links), 50),
    starred: top(reacted(rows), 5).map(({ row }) => publicRow(row)),
  };
}
