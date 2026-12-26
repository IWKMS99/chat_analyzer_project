import type { ExportSource } from "./input";
import { runStudy, type StudyRequest, type StudyResult } from "../studio/study";
import { buildReport, matches } from "./metrics";
import { type Chat, type Message, ImportError, readExport, mergeExports, MAX_LOCAL_BYTES } from "./parser";

export { MAX_LOCAL_BYTES } from "./parser";
export const MAX_PAGE_SIZE = 500;

export type Kind = "text" | "photo" | "video" | "voice" | "sticker" | "file" | "other";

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
}

export interface Row {
  id: string;
  person: string;
  time: number;
  text: string;
  kind: Kind;
  reactions: number;
  reply?: string;
  seconds?: number;
  transcript?: string;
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

export type Request = { seq: number } & (
  | { type: "load"; file: ExportSource; extra?: ExportSource[] }
  | { type: "study"; request: StudyRequest }
  | { type: "select"; index: number }
  | { type: "report"; filters: Filters }
  | { type: "search"; filters: Filters; offset: number; limit: number; oldest: boolean }
);

export type Response = { seq: number } & (
  | { type: "info"; info: Info }
  | { type: "study"; result: StudyResult }
  | { type: "report"; report: Report }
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
  private cached?: { key: string; rows: Message[] };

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
      this.cached = { key, rows: key === "{}" ? original : original.filter(matches(filters)) };
    }
    return this.cached.rows;
  }

  private row = ({ id, person, time, text, kind, reactions, replyId, seconds, transcript }: Message): Row => {
    const result: Row = { id, person, time, text, kind, reactions, seconds, transcript };
    const target = replyId && this.byId.get(replyId);
    if (target) {
      result.reply = target.text.trim().slice(0, 160) || this.chat.names.get(target.person);
    }
    return result;
  };

  query(request: Extract<Request, { type: "search" | "report" }>): Response {
    const { seq, filters } = request;
    const rows = this.filter(filters);
    if (request.type === "report") {
      const report = buildReport(rows, this.chat.names, this.byId, this.row);
      return { seq, type: "report", report };
    }
    const offset = Math.max(0, Math.trunc(request.offset));
    const limit = Math.max(0, Math.min(MAX_PAGE_SIZE, Math.trunc(request.limit)));
    const end = Math.max(0, rows.length - offset);
    const page = request.oldest
      ? rows.slice(offset, offset + limit)
      : rows.slice(Math.max(0, end - limit), end).reverse();
    return { seq, type: "search", total: rows.length, rows: page.map(this.row) };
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
        }
        if (request.type === "load" && chats.length > 1) chats = mergeExports(chats);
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
