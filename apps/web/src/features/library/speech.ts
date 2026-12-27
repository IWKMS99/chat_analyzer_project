import type { Segment } from "./bridge";
const normalize = (s: string) => s.toLowerCase().replace(/ё/g, "е");
export function includesSpeech(text: string, query: string) {
  return normalize(text).includes(normalize(query.trim()));
}
export function stamp(seconds: number, subtitle = false) {
  const ms = Math.round(seconds * 1000);
  const two = (n: number) => (n < 10 ? "0" + n : String(n));
  return (
    (seconds >= 3600 || subtitle ? two(Math.floor(ms / 3600000)) + ":" : "") +
    two(Math.floor(ms / 60000) % 60) +
    ":" +
    two(Math.floor(ms / 1000) % 60) +
    (subtitle ? "," + String((ms % 1000) + 1000).slice(1) : "")
  );
}
export function srt(parts: Segment[]) {
  return parts
    .map(
      (s, i) =>
        i + 1 + "\n" + stamp(s.start, true) + " --> " + stamp(s.end, true) + "\n" + s.text.trim() + "\n",
    )
    .join("\n");
}
export function summarize(parts: Segment[]) {
  const stop = new Set(
    "это вот очень уже быть как что чтобы когда этот где или поэтому просто надо потом тогда всё все еще если про мне здесь мой сейчас тоже еще уже нас this what that from when with your will were have been really here about for the and you so".split(
      " ",
    ),
  );
  const freq = new Map<string, number>();
  const words = parts.map((p) =>
    Array.from(new Set((p.text.toLowerCase().match(/[\p{L}]{4,}/gu) || []).filter((t) => !stop.has(t)))),
  );
  for (const entry of words) for (const term of entry) freq.set(term, (freq.get(term) || 0) + 1);
  const topics = [...freq.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([w]) => w);
  const selected = words
    .map((list, i) => ({
      idx: i,
      value: list.reduce((s, w) => s + Math.log(1 + (freq.get(w) || 0)), 0) / Math.sqrt(list.length + 1),
    }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 3)
    .sort((a, b) => a.idx - b.idx)
    .map((x) => x.idx);
  return { topics, selected };
}
