import { fold } from "../../shared/message";
import type { Source } from "./shared";
import { seeded, wordsOf, add, rankings, dateKey } from "./shared";
import type { Message } from "../../shared/message";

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
  function normal(s: string) {
    const text = fold(s.normalize("NFKC")).trim();
    return /[^\S ]| {2}/.test(text) ? text.replace(/\s+/g, " ") : text;
  }
  const banned = options.exclude.map(normal).filter(Boolean);
  const muted = new Set(options.muted);
  const domain = /(?:https?:|www\.|t\.me\/|@|(?:[\p{L}\d-]+\.)+[\p{L}]{2,}(?:[/?#]|\s|$|[.,!?]))/iu;
  const longNumber = /\p{Nd}(?:[\s().–—-]*\p{Nd}){5}/u;
  function allowed(label: string) {
    if (banned.some((word) => label.includes(word))) return false;
    if (!options.hideLinks) return true;
    // Most messages have no domain punctuation. In particular a long number
    // should never trigger an expensive Unicode domain search.
    return !longNumber.test(label) && (!/[.:@]/.test(label) || !domain.test(label));
  }
  const safe = (value: string) => allowed(normal(value));
  const blocked = new Set(muted);
  for (const [id, name] of chat.names) if (!safe(name || id)) blocked.add(id);
  const ok = (m: Message, label?: string) =>
    !blocked.has(m.person) &&
    m.text.trim().length >= 5 &&
    m.text.length <= 175 &&
    (!options.hideLinks || !m.links?.length) &&
    allowed(label ?? normal(m.text));
  const rows = chat.messages,
    eligible: number[] = [],
    labels = new Map<string, string>(),
    terms = new Map<string, Map<string, number>>();
  const globalCounts = new Map<string, number>();
  const needOrigins = options.mode === "mix" || options.mode === "origin";
  const needStyle = options.mode === "mix" || options.mode === "style";
  const needWords = needOrigins || needStyle;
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
    const normalized = m.text.length <= 350 ? normal(m.text) : undefined;
    if (normalized !== undefined) {
      if (existing.has(normalized)) repeated.add(normalized);
      else existing.add(normalized);
    }
    if (!ok(m, normalized)) {
      if (needOrigins && outside.size < 50000)
        for (const t of wordsOf(m.text)) if (!origins.has(t)) outside.add(t);
      continue;
    }
    if (!firstBy.has(m.person)) firstBy.set(m.person, m);
    const label = chat.names.get(m.person) || m.person;
    labels.set(m.person, label);
    eligible.push(i);
    dates.add(dateKey(m.time));
    for (const item of m.breakdown || [])
      if (!/^\d+$/.test(item.label) && item.label !== "custom") reactions.add(item.label);
    if (!needWords) continue;
    if (!terms.has(m.person)) terms.set(m.person, new Map());
    const counted = terms.get(m.person)!;
    // The per-person cap bounds vocabulary memory, never first appearances.
    for (const token of wordsOf(m.text)) {
      if (banned.length && banned.some((w) => normal(token).includes(w))) continue;
      if (
        needStyle &&
        (counted.has(token) || counted.size < 2400) &&
        (globalCounts.has(token) || globalCounts.size < 100000)
      ) {
        add(counted, token);
        add(globalCounts, token);
      }
      if (!needOrigins) continue;
      if (!origins.has(token) && origins.size < 40000) origins.set(token, { first: i, authors: new Set() });
      const org = origins.get(token);
      if (org && org.authors.size < 3) org.authors.add(m.person);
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
    const distinct = new Map(other.map((value) => [normal(value), value]));
    distinct.delete(normal(solution));
    const alternatives = shuffled([...distinct.values()].filter(Boolean)).slice(0, 3);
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
    if (["author", "date", "next", "reaction"].includes(mode) && repeated.has(normal(text))) continue;
    if (mode === "author") ask(mode, m, text, by, sample(authors, 16));
    if (mode === "finish" || mode === "truth") {
      const parts = endings(m);
      if (parts.length < 3) continue;
      const head = parts.slice(0, -1).join(" "),
        end = parts[parts.length - 1];
      const choices = others()
        .map((r) => endings(r).pop()!)
        .filter(
          (x) =>
            normal(x) !== normal(end) &&
            head.length + x.length < 175 &&
            !existing.has(normal(head + " " + x)),
        );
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
      // Frequency alone makes common group vocabulary indistinguishable.
      // Reward repeated words concentrated on one author. Avoid distractors
      // who actually use the entire proposed vocabulary more frequently.
      const mine = terms.get(id)!;
      const distinctive = new Map<string, number>();
      for (const [word, count] of mine) {
        const overall = globalCounts.get(word) || count;
        distinctive.set(word, Math.log2(1 + count) * (count / (overall + 1)));
      }
      const words = rankings(distinctive, 5).map((w) => w.label);
      const others = sample(names, 18)
        .filter((who) => who !== id && words.some((w) => (terms.get(who)?.get(w) || 0) < mine.get(w)!))
        .map((who) => labels.get(who)!);
      const first = firstBy.get(id)!;
      if (words.length >= 3) ask(mode, first, words.join(" · "), labels.get(id)!, others);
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
