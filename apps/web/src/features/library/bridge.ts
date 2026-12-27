import type { Kind } from "../../shared/message";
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
  models: { id: ModelId; size: number; ready: boolean }[];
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
export const modelLabels = {
  "multilingual-e5-small": "Multilingual E5",
  "faster-whisper-small": "Whisper Small",
  "faster-whisper-tiny": "Whisper Tiny",
};
export type ModelId = keyof typeof modelLabels;
export type SpeechModel = Exclude<ModelId, "multilingual-e5-small">;
export type ImportSummary = {
  read: number;
  added: number;
  updated: number;
  unchanged: number;
  skipped: number;
  chats: number;
};
type Period = { from: string; to: string };
type PageCursor = [number, number] | null;
type Page = { messages: unknown[]; after: PageCursor };
type Scope = { chat?: number; chats?: never } | { chats: number[]; chat?: never };
export type SearchQuery = Partial<Period> & {
  query: string;
  offset: number;
  author?: string;
  kind?: Kind;
  chat: number;
  semantic?: boolean;
};

// Wire contract shared by all callers. Only the native picker can supply a filesystem path.
type Operation<Reply, Args = object> = { reply: Reply; args: Args };
type Protocol = {
  status: Operation<Status>;
  active: Operation<boolean>;
  lock: Operation<Status>;
  select: Operation<Status, { number: number }>;
  unlock: Operation<Status, { password: string; create: boolean }>;
  import: Operation<ImportSummary, { target?: number }>;
  remove: Operation<Status, { chat: number }>;
  install: Operation<Status, { model: ModelId; local?: boolean }>;
  page: Operation<Page, Period & { chat: number; after: PageCursor }>;
  overview: Operation<Overview, Scope>;
  context: Operation<Hit[], { uid: number }>;
  media: Operation<Media, { uid: number }>;
  search: Operation<Hit[], SearchQuery>;
  index: Operation<number, { chat: number }>;
  speech: Operation<
    { count: number; failed: number },
    {
      chat: number;
      model: SpeechModel;
      language: string;
      uid?: number;
    }
  >;
};
type Op = keyof Protocol;
export type Command<K extends Op = Op> = {
  [P in K]: { op: P } & Protocol[P]["args"];
}[K];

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

export async function request<K extends Op>(data: Command<K> & { op: K }): Promise<Protocol[K]["reply"]> {
  if (afterReload) await afterReload;
  const notify = (unlocked: boolean) =>
    window.dispatchEvent(new CustomEvent("library-session", { detail: unlocked }));
  try {
    const result = await native().core.invoke<Protocol[K]["reply"]>("library", { request: data });
    if (typeof result === "object" && result !== null && "unlocked" in result) notify(result.unlocked);
    return result;
  } catch (e) {
    if (String(e) === "locked" || String(e) === "engine") notify(false);
    throw e;
  }
}
export function interrupt() {
  return native().core.invoke("interrupt");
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
    let after: PageCursor = null;
    let full = false;
    do {
      if (aborted()) throw new Error("cancelled");
      const batch: Page = await request({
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
