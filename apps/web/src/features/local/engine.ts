import type { ExportSource } from "./input";
import type { Kind, Chat, Message, Row } from "../../shared/message";
import { runStudy, type StudyRequest, type StudyResult } from "../studio/study";
import { comparePeriods, type Periods, type Comparison } from "./changes";
import { replies } from "../studio/discussions/replies";
import { buildReport, matches } from "./metrics";
import { ImportError, readExport, mergeExports, MAX_LOCAL_BYTES } from "./parser";

export { MAX_LOCAL_BYTES } from "./parser";
export const MAX_PAGE_SIZE = 500;

export type { Kind, Row } from "../../shared/message";

export interface Person {
  id: string;
  name: string;
  count: number;
  words: number;
  reactions: number;
  replies: number;
  medianSec: number | null;
  media: number;
  starts: number;
}

export interface Filters {
  from?: string;
  to?: string;
  person?: string;
  kind?: Kind;
  query?: string;
  weekday?: number;
  hour?: number;
  word?: string;
  withWords?: string[];
  emoji?: string;
  reaction?: string;
  replyTo?: string;
}

export interface ChatInfo {
  name: string;
  count: number;
}

export interface Info {
  owner?: string;
  chats: ChatInfo[];
  index: number;
  people: Pick<Person, "id" | "name">[];
  from: string;
  to: string;
  skipped: number;
}

export interface Frequency {
  label: string;
  count: number;
}

export interface Report {
  total: number;
  words: number;
  reactions: number;
  medianSec: number | null;
  replies: number;
  people: Person[];
  daily: { day: string; count: number }[];
  heat: number[][];
  kinds: Record<Kind, number>;
  terms: Frequency[];
  emojis: Frequency[];
  reactionTypes: Frequency[];
  pairs: { source: string; target: string; count: number }[];
  streak: number;
  starred: Row[];
}

export type SearchOrder = "recent" | "oldest" | "reactions" | "answers";

export type Request = { seq: number } & (
  | { type: "load"; file: ExportSource; extra?: ExportSource[] }
  | { type: "study"; request: StudyRequest }
  | { type: "select"; index: number }
  | { type: "report"; filters: Filters }
  | { type: "compare"; dates: Periods; filters: Filters }
  | {
      type: "search";
      filters: Filters;
      offset: number;
      limit: number;
      oldest?: boolean;
      order?: SearchOrder;
      saved?: string[];
    }
);

export type Response = { seq: number } & (
  | { type: "info"; info: Info }
  | { type: "study"; result: StudyResult }
  | { type: "report"; report: Report }
  | { type: "compare"; result: Comparison }
  | { type: "search"; total: number; rows: Row[] }
  | { type: "error"; code: ImportError["code"] | "unexpected" }
);

function day(time: number): string {
  return new Date(time).toISOString().slice(0, 10);
}

// All per-message data remains in the worker. Only the selected chat gets a
// reply index and a single cached selection, shared by reports and paging.
class Selection {
  readonly info: Info;
  private readonly chat: Chat;
  private readonly byId = new Map<string, Message>();
  private cached?: { key: string; rows: Message[]; ranking?: { order: SearchOrder; rows: Message[] } };

  constructor(chats: Chat[], index: number) {
    const chat = chats[index];
    if (!chat?.messages.length) throw new ImportError("empty");
    this.chat = chat;
    const { names, messages, skipped } = chat;
    for (const message of messages) this.byId.set(message.id, message);
    this.info = {
      chats: chats.map((item) => ({ name: item.name, count: item.messages.length })),
      index,
      owner: chat.owner,
      people: Array.from(names, ([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name)),
      from: day(messages[0].time),
      to: day(messages[messages.length - 1].time),
      skipped,
    };
  }

  private filter(filters: Filters) {
    const key = JSON.stringify(filters);
    if (this.cached?.key !== key) {
      const original = this.chat.messages;
      this.cached = { key, rows: key === "{}" ? original : original.filter(matches(filters, this.byId)) };
    }
    return this.cached.rows;
  }

  private row = ({ id, person, time, text, kind, reactions, replyId, seconds, transcript }: Message): Row => {
    const result: Row = { id, person, time, text, kind, reactions, seconds, transcript };
    const target = replyId && this.byId.get(replyId);
    if (target && !target.generatedId) {
      result.reply = target.text.trim().slice(0, 160) || this.chat.names.get(target.person);
    }
    return result;
  };

  private ranked(rows: Message[], order: SearchOrder) {
    const cache = this.cached!;
    if (cache.ranking?.order === order) return cache.ranking.rows;
    const ranked = rows.slice().reverse();
    if (order === "answers") {
      const graph = replies(this.chat);
      const score = (m: Message) => graph.answers[graph.positions.get(m.id)!];
      ranked.sort((a, b) => score(b) - score(a));
    } else ranked.sort((a, b) => b.reactions - a.reactions);
    cache.ranking = { order, rows: ranked };
    return ranked;
  }

  query(request: Extract<Request, { type: "search" | "report" | "compare" }>): Response {
    const { seq, filters } = request;
    if (request.type === "compare") {
      const { dates } = request;
      const rows = this.filter({ ...filters, from: dates.from, to: dates.to });
      return {
        seq,
        type: "compare",
        result: comparePeriods(rows, dates, this.chat.names, this.byId, this.row),
      };
    }
    const rows = this.filter(filters);
    if (request.type === "report") {
      const report = buildReport(rows, this.chat.names, this.byId, this.row);
      return { seq, type: "report", report };
    }
    const offset = Math.max(0, Math.trunc(request.offset));
    const limit = Math.max(0, Math.min(MAX_PAGE_SIZE, Math.trunc(request.limit)));
    const order = request.order ?? (request.oldest ? "oldest" : "recent");
    const all = order === "reactions" || order === "answers" ? this.ranked(rows, order) : rows;
    const saved = request.saved && new Set(request.saved);
    const visible = saved ? all.filter((row) => saved.has(row.id)) : all;
    const end = Math.max(0, visible.length - offset);
    const page =
      order === "recent"
        ? visible.slice(Math.max(0, end - limit), end).reverse()
        : visible.slice(offset, offset + limit);
    const index = order === "answers" ? replies(this.chat) : undefined;
    const data = page.map((m) => {
      const item = this.row(m);
      if (index) item.answers = index.answers[index.positions.get(m.id)!] ?? 0;
      return item;
    });
    return { seq, type: "search", total: visible.length, rows: data };
  }
}

export class LocalEngine {
  private chats: Chat[] = [];
  private selection?: Selection;

  async handle(request: Request): Promise<Response> {
    const { seq } = request;
    try {
      if (request.type === "load" || request.type === "select") {
        let chats = request.type === "load" ? await readExport(request.file) : this.chats;
        if (request.type === "load" && request.extra?.length) {
          let bytes = request.file.size;
          for (const file of request.extra) {
            bytes += file.size;
            if (bytes > MAX_LOCAL_BYTES) throw new ImportError("too_large");
            chats.push(...(await readExport(file)));
          }
          chats = mergeExports(chats);
        }
        const index =
          request.type === "select" ? request.index : chats.findIndex((chat) => chat.messages.length);
        // Keep the previous chat on any load or selection error.
        this.selection = new Selection(chats, index);
        this.chats = chats;
        return { seq, type: "info", info: this.selection.info };
      }
      if (!this.selection) throw new ImportError("empty");
      if (request.type === "study")
        return {
          seq,
          type: "study",
          result: runStudy(request.request, this.chats, this.selection.info.index),
        };
      return this.selection.query(request);
    } catch (error) {
      // JSON parser errors may contain excerpts from the private conversation.
      return { seq, type: "error", code: error instanceof ImportError ? error.code : "unexpected" };
    }
  }
}
