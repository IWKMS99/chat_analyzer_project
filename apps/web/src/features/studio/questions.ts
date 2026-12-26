import type { Source } from "./shared";
import { seeded, wordsOf, add, rankings, dateKey } from "./shared";
import type { Message } from "../local/parser";

export const modes = ["author", "finish", "date", "next", "truth", "reaction", "style", "origin"] as const;
export type Mode = (typeof modes)[number];
export type QuizOptions = {
  seed: number;
  mode: Mode | "mix";
  exclude: string[];
  muted: string[];
  rounds: number;
  hideLinks: boolean;
};
export type Riddle = {
  mode: Mode;
  text: string;
  answers: string[];
  correct: number;
  id: string;
  time: number;
  by: string;
  note: string;
  real?: string;
};

export function questions({ chat }: Source, options: QuizOptions) {
  const random = seeded(options.seed);
  function shuffled<T>(items: T[]) {
    for (let i = items.length - 1; i >= 1; i--) {
      const j = Math.floor(random() * (i + 1));
      [items[i], items[j]] = [items[j], items[i]];
    }
    return items;
  }
  function sample<T>(items: T[], n: number) {
    const subset: T[] = [];
    const count = Math.min(n, items.length);
    if (items.length <= n) return shuffled(items.slice());
    for (let i = 0; i < count; i++) subset.push(items[Math.floor(random() * items.length)]);
    return subset;
  }
  const banned = options.exclude.map((w) => w.trim().toLowerCase()).filter(Boolean);
  const muted = new Set(options.muted);
  const sensitive =
    /(?:https?:|www\.|t\.me\/|@|(?:\d[\s().-]*){6,}|(?:[a-z0-9-]+\.)+(?:com|ru|org|net|io|me|app|рф|dev)\b)/iu;
  const safe = (value: string) =>
    !banned.some((w) => value.toLowerCase().includes(w)) && (!options.hideLinks || !sensitive.test(value));
  const ok = (m: Message) =>
    !muted.has(m.person) &&
    m.text.trim().length >= 5 &&
    m.text.length <= 175 &&
    safe(m.text) &&
    safe(chat.names.get(m.person) || m.person) &&
    (!options.hideLinks || !m.links?.length);
  const rows = chat.messages,
    eligible: number[] = [],
    labels = new Map<string, string>(),
    terms = new Map<string, Map<string, number>>();
  const origins = new Map<string, { first: number; authors: Set<string> }>(),
    reactions = new Set<string>();
  const existing = new Set<string>(),
    repeated = new Set<string>(),
    outside = new Set<string>();
  const uniqueNameCount = new Map<string, number>();
  const firstBy = new Map<string, Message>();
  const dates = new Set<string>();
  for (let i = 0; i < rows.length; i++) {
    const m = rows[i];
    const normalized = m.text.trim().toLowerCase();
    if (existing.has(normalized)) repeated.add(normalized);
    else existing.add(normalized);
    if (!ok(m)) {
      if (outside.size < 50000) for (const t of wordsOf(m.text)) if (!origins.has(t)) outside.add(t);
      continue;
    }
    if (!firstBy.has(m.person)) firstBy.set(m.person, m);
    const label = chat.names.get(m.person) || m.person;
    labels.set(m.person, label);
    eligible.push(i);
    dates.add(dateKey(m.time));
    for (const item of m.breakdown || [])
      if (!/^\d+$/.test(item.label) && item.label !== "custom") reactions.add(item.label);
    if (!terms.has(m.person)) terms.set(m.person, new Map());
    const counted = terms.get(m.person)!;
    if (counted.size < 2400) {
      for (const token of wordsOf(m.text)) {
        if (banned.some((w) => token.includes(w))) continue;
        add(counted, token);
        if (!origins.has(token) && origins.size < 40000) origins.set(token, { first: i, authors: new Set() });
        const org = origins.get(token);
        if (org && org.authors.size < 3) org.authors.add(m.person);
      }
    }
  }
  const names = Array.from(labels.keys());
  for (const name of labels.values()) add(uniqueNameCount, name);
  // Equal display names should remain playable without exposing Telegram identifiers.
  for (const [i, id] of names.entries()) {
    const name = chat.names.get(id) || id;
    if ((uniqueNameCount.get(name) || 0) > 1) labels.set(id, name + " · " + (i + 1));
  }
  const authors = Array.from(labels.values()),
    days = Array.from(dates),
    symbols = Array.from(reactions);
  const firsts = shuffled(
    Array.from(origins).filter(
      ([word, o]) => o.authors.size >= 2 && !outside.has(word) && outside.size < 50000,
    ),
  );
  const deck: Riddle[] = [],
    seen = new Set<string>();
  const profiles = shuffled(Array.from(terms.keys()));
  const requested = Math.max(1, Math.min(100, options.rounds));
  const picks = shuffled(eligible.slice());
  const mix = shuffled([...modes]);
  let cursor = 0;
  function ask(
    mode: Mode,
    base: Message,
    text: string,
    solution: string,
    other: string[],
    note = "",
    real?: string,
  ) {
    const alternatives = shuffled([...new Set(other)].filter((o) => !!o && o !== solution)).slice(0, 3);
    if (
      !solution ||
      !alternatives.length ||
      seen.has(mode + text) ||
      ![
        text,
        real || "",
        labels.get(base.person) || "",
        note,
        ...(mode === "date" ? [] : [solution, ...alternatives]),
      ].every(safe)
    )
      return;
    const answers = shuffled([...alternatives, solution]);
    seen.add(mode + text);
    deck.push({
      mode,
      text,
      answers,
      correct: answers.indexOf(solution),
      id: base.id,
      time: base.time,
      by: labels.get(base.person)!,
      note,
      real,
    });
  }
  const endings = (m: Message) => m.text.trim().split(/\s+/);
  for (
    let attempt = 0;
    attempt < Math.min(3000, Math.max(picks.length * 12, 100)) && picks.length && deck.length < requested;
    attempt++
  ) {
    const mode = options.mode === "mix" ? mix[attempt % mix.length] : options.mode;
    const index = picks[cursor++ % picks.length],
      m = rows[index],
      text = m.text.trim(),
      by = labels.get(m.person)!;
    const others = () => sample(picks, 24).map((i) => rows[i]);
    if (["author", "date", "next", "reaction"].includes(mode) && repeated.has(text.toLowerCase())) continue;
    if (mode === "author") ask(mode, m, text, by, sample(authors, 16));
    if (mode === "finish" || mode === "truth") {
      const parts = endings(m);
      if (parts.length < 3) continue;
      const head = parts.slice(0, -1).join(" "),
        end = parts[parts.length - 1];
      const choices = others()
        .map((r) => endings(r).pop()!)
        .filter((x) => x !== end && !existing.has((head + " " + x).toLowerCase()));
      if (mode === "finish") ask(mode, m, head + " …", end, choices, "", text);
      else if (choices.length) {
        const real = random() < 0.5;
        ask(mode, m, real ? text : head + " " + choices[0], real ? "1" : "0", [real ? "0" : "1"], "", text);
      }
    }
    if (mode === "date") ask(mode, m, text, dateKey(m.time), sample(days, 22));
    if (mode === "next") {
      const next = rows[index + 1];
      if (next && ok(next) && next.time - m.time < 3600000)
        ask(
          mode,
          m,
          text,
          next.text.trim(),
          others()
            .map((o) => o.text.trim())
            .filter((t) => t.length < 96),
          labels.get(next.person) || "",
        );
    }
    if (mode === "reaction") {
      const winner = [...(m.breakdown || [])].sort((a, b) => b.count - a.count)[0];
      if (winner && reactions.has(winner.label))
        ask(
          mode,
          m,
          text,
          winner.label,
          symbols.filter((s) => !m.breakdown!.some((b) => b.label === s)),
        );
    }
    if (mode === "style") {
      const id = profiles.pop();
      if (!id) continue;
      const words = rankings(terms.get(id)!, 6).map((w) => w.label);
      const first = firstBy.get(id)!;
      if (words.length >= 3) ask(mode, first, words.join(" · "), labels.get(id)!, sample(authors, 15));
    }
    if (mode === "origin") {
      const first = firsts.pop();
      if (first) {
        const source = rows[first[1].first];
        ask(mode, source, first[0], labels.get(source.person)!, sample(authors, 16), "", source.text);
      }
    }
  }
  return { deck, eligible: picks.length };
}
