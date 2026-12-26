import type { Kind } from "../local/engine";
export interface Stored {
  id: number;
  name: string;
  kind: string;
  owner: string;
  first: number;
  last: number;
  count: number;
  photos: number;
  voice: number;
  linked: number;
  vectors: number;
  transcripts: number;
  seconds: number | null;
}
export interface Hit {
  id: string;
  uid: number;
  chat: number;
  time: number;
  person: string;
  name: string;
  kind: Kind;
  text: string;
  duration: number | null;
  transcript: string;
  hasFile: boolean;
}
export interface Status {
  number: number;
  libraries: number[];
  exists: boolean;
  unlocked: boolean;
  chats: Stored[];
  models: { id: string; size: number; ready: boolean }[];
}
export interface Overview {
  people: number;
  days: number;
  months: { month: string; count: number; people: number }[];
  top: { name: string; count: number; person: string }[];
  media: Partial<Record<Kind, number>>;
}
export interface Segment {
  start: number;
  end: number;
  text: string;
}
export interface Media {
  url: string;
  segments: Segment[];
}
export type Progress = { phase: string; done: number; total: number };
export type Command = { op: string; [k: string]: unknown };

interface Native {
  core: { invoke: <T>(name: string, payload?: Record<string, unknown>) => Promise<T> };
  event: { listen: <T>(name: string, callback: (e: { payload: T }) => void) => Promise<() => void> };
}
export const native = () => (window as unknown as { __TAURI__: Native }).__TAURI__;
// The native process may outlive a WebView reload. Close its previous
// session before any new page can ask for a list of chats.
const afterReload =
  import.meta.env.MODE === "desktop" &&
  (performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined)?.type ===
    "reload"
    ? native()
        .core.invoke("library", { request: { op: "lock" } })
        .catch(() => undefined)
    : undefined;

export async function request<T>(data: Command): Promise<T> {
  if (afterReload) await afterReload;
  const notify = (unlocked: boolean) =>
    window.dispatchEvent(new CustomEvent("library-session", { detail: unlocked }));
  try {
    const result = await native().core.invoke<T>("library", { request: data });
    if (["lock", "unlock", "status"].includes(data.op)) notify((result as Status).unlocked);
    return result;
  } catch (e) {
    if (String(e) === "locked" || String(e) === "engine") notify(false);
    throw e;
  }
}
export function interrupt() {
  return native().core.invoke("interrupt");
}

export const modelLabels: Record<string, string> = {
  "multilingual-e5-small": "Multilingual E5",
  "faster-whisper-small": "Whisper Small",
  "faster-whisper-tiny": "Whisper Tiny",
};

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

export async function loadSelection(
  chats: Stored[],
  from: string,
  to: string,
  aborted: () => boolean,
  progress: (p: Progress) => void,
) {
  let size = 0,
    count = 0;
  const parts: BlobPart[] = [];
  const total = chats.reduce((s, x) => s + x.count, 0);
  const append = (text: string) => {
    const piece = new TextEncoder().encode(text);
    size += piece.byteLength;
    if (size > 128 * 1024 * 1024) throw new Error("range");
    parts.push(piece);
  };
  const owner = chats[0]?.owner;
  const profile = owner && chats.every((c) => c.owner === owner) ? { user_id: owner } : {};
  append('{"personal_information":' + JSON.stringify(profile) + ',"chats":{"list":[');
  const inPeriod = chats.filter(
    (c) => (!from || c.last >= Date.parse(from)) && (!to || c.first < Date.parse(to) + 86400000),
  );
  for (const [i, c] of inPeriod.entries()) {
    append(
      (i ? "," : "") +
        JSON.stringify({ id: c.id, name: c.name, type: c.kind }).slice(0, -1) +
        ',"messages":[',
    );
    let after: number[] | null = null;
    let full = false;
    do {
      if (aborted()) throw new Error("cancelled");
      const batch: { messages: unknown[]; after: number[] | null } = await request({
        op: "page",
        chat: c.id,
        after,
        from,
        to,
      });
      if (batch.messages.length) {
        append((full ? "," : "") + JSON.stringify(batch.messages).slice(1, -1));
        full = true;
      }
      count += batch.messages.length;
      after = batch.after;
      progress({ phase: "open", done: count, total });
    } while (after);
    append("]}");
  }
  append("]}}");
  if (!count) throw new Error("empty");
  if (aborted()) throw new Error("cancelled");
  return new File(parts, "library.json", { type: "application/json" });
}
