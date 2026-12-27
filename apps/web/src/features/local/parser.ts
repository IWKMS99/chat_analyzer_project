import type { Kind } from "../../shared/message";
import type { Row } from "./engine";

import { MAX_LOCAL_BYTES, type ExportSource } from "./input";
export { MAX_LOCAL_BYTES } from "./input";

export class ImportError extends Error {
  constructor(readonly code: "too_large" | "read" | "json" | "schema" | "empty" | "author_conflict") {
    super(code);
  }
}

export interface Message extends Omit<Row, "reply"> {
  replyId?: string;
  breakdown?: { label: string; count: number }[];
  starts: boolean;
  links?: string[];
  path?: string;
  generatedId?: boolean;
}

export interface Chat {
  name: string;
  names: Map<string, string>;
  messages: Message[];
  skipped: number;
  owner?: string;
  identity?: string;
  mode?: string;
}

type Dict = Record<string, unknown>;
function object(value: unknown): value is Dict {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function label(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function id(value: unknown): string {
  return Number.isSafeInteger(value) ? String(value) : label(value);
}

const ISO =
  /^(\d{4})-(\d\d)-(\d\d)(?:[T ]([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?(Z|[+-]\d\d:?\d\d)?)?$/i;

// Preserve the export's wall clock on every device. Only explicit offsets shift
// clock hours. A Unix timestamp is a UTC fallback for records without a valid date.
function timestamp(message: Dict): number {
  const date = label(message.date);
  const match = ISO.exec(date);
  if (match) {
    const [, year, month, day, hour, zone] = match;
    // Date.parse otherwise accepts impossible dates like February 31.
    const days = +day > 28 ? new Date(Date.UTC(+year, +month, 0)).getUTCDate() : 28;
    if (+day <= days) {
      const value = Date.parse(hour ? date.replace(" ", "T") + (zone ? "" : "Z") : date);
      if (Number.isFinite(value)) return value;
    }
  }
  const seconds = id(message.date_unixtime);
  return /^\d{1,11}$/.test(seconds) ? Number(seconds) * 1000 : NaN;
}

function textContent(value: unknown): string {
  if (typeof value === "string") return value;
  if (!Array.isArray(value)) return "";
  return value
    .map((part: unknown) => {
      if (typeof part === "string") return part;
      return object(part) && typeof part.text === "string" ? part.text : "";
    })
    .join("");
}

function media(message: Dict): Kind {
  const type = label(message.media_type);
  if (type === "sticker" || message.sticker_emoji) return "sticker";
  if (type === "voice_message" || type === "voice") return "voice";
  if (type === "video_message" || type === "video_file" || type === "video" || type === "animation")
    return "video";
  if (message.photo || type === "photo") return "photo";
  if (message.file || message.file_name || type === "audio_file" || type === "document") return "file";
  if (
    type ||
    message.poll ||
    message.location_information ||
    message.contact_information ||
    message.venue ||
    message.game ||
    message.invoice ||
    message.dice ||
    message.is_deleted ||
    message.deleted
  )
    return "other";
  return "text";
}

function reactionCounts(value: unknown): Message["breakdown"] {
  const entries = object(value) ? (value.results ?? value.items ?? value.recent) : value;
  if (!Array.isArray(entries) || !entries.length) return undefined;
  const breakdown: NonNullable<Message["breakdown"]> = [];
  for (const item of entries as unknown[]) {
    let symbol = label(item);
    let count = 1;
    if (object(item)) {
      symbol = label(item.emoji) || label(item.reaction) || label(item.text);
      if (!symbol && item.type === "paid") symbol = "⭐";
      if (!symbol && item.type === "custom_emoji") symbol = id(item.document_id) || "custom";
      if (item.count !== undefined) count = Number(id(item.count));
    }
    // A reaction count is a weight. Never expand it into an array of this length.
    if (symbol && Number.isSafeInteger(count) && count > 0 && count <= 2_147_483_647) {
      breakdown.push({ label: symbol, count });
    }
  }
  return breakdown;
}

// An export without media should not erase a linked recording and its transcript.
// Never reuse either when a new file has replaced the old one.
function revision(previous: Message, next: Message): Message {
  if (next.kind !== previous.kind || (next.path && next.path !== previous.path)) return next;
  if (previous.path && !next.path) next.path = previous.path;
  if (next.seconds === undefined && previous.seconds !== undefined) next.seconds = previous.seconds;
  if (!next.transcript && previous.transcript) next.transcript = previous.transcript;
  return next;
}

function parseChat(name: string, entries: unknown[]): Chat {
  const names = new Map<string, string>();
  const messages: Message[] = [];
  const positions = new Map<string, number>();
  const generated: Message[] = [];
  for (let i = 0; i < entries.length; i++) {
    const item = entries[i];
    // Release the raw export as we go, including the duplicate text_entities data.
    entries[i] = null;
    if (!object(item) || (item.type !== undefined && item.type !== "message")) continue;
    const time = timestamp(item);
    if (!Number.isFinite(time)) continue;
    const sender = label(item.from) || label(item.author);
    const deleted = item.is_deleted || item.deleted || item.media_type === "deleted_message";
    const person = id(item.from_id) || sender || (deleted ? "UnknownUser" : "");
    if (!person) continue;
    const text = textContent(item.text ?? item.text_entities);
    const kind = media(item);
    if (kind === "text" && !text.trim()) continue;
    const originalId = id(item.id);
    if (sender || !names.has(person)) names.set(person, sender || person);
    const reply = object(item.reply_to) ? item.reply_to : {};
    const replyId = id(item.reply_to_message_id ?? reply.message_id ?? reply.reply_to_message_id);
    const breakdown = reactionCounts(item.reactions);
    const duration = item.duration_seconds;
    const file = label(kind === "photo" ? item.photo : item.file);
    const links = (
      Array.isArray(item.text) ? item.text : Array.isArray(item.text_entities) ? item.text_entities : []
    ).flatMap((p) => (object(p) && label(p.href) ? [label(p.href)] : []));
    if (Array.isArray(item.links)) for (const link of item.links) if (label(link)) links.push(label(link));
    const transcript = label(item.transcription) || label(item.transcript);
    const extra: Partial<Message> = {};
    if (!originalId) extra.generatedId = true;
    if (links.length) extra.links = [...new Set(links)];
    if (file && !file.startsWith("(")) extra.path = file.split("\\").join("/");
    if (transcript) extra.transcript = transcript;
    if (typeof duration === "number" && Number.isFinite(duration) && duration >= 0 && duration <= 864000)
      extra.seconds = duration;
    const row: Message = {
      ...extra,
      id: originalId,
      time,
      person,
      text,
      kind,
      breakdown,
      replyId: replyId || undefined,
      reactions: breakdown?.reduce((sum, part) => sum + part.count, 0) ?? 0,
      starts: false,
    };
    const index = positions.get(originalId);
    if (index !== undefined) {
      const previous = messages[index];
      if (previous.person !== row.person) throw new ImportError("author_conflict");
      messages[index] = revision(previous, row);
    } else {
      if (originalId) positions.set(originalId, messages.length);
      else generated.push(row);
      messages.push(row);
    }
  }
  // Assign synthetic IDs only after all explicit IDs are known.
  let seq = 0;
  for (const row of generated) {
    while (positions.has("row:" + seq)) seq++;
    row.id = "row:" + seq++;
  }
  chronological(messages);
  return { name, names, messages, skipped: entries.length - messages.length };
}

function chronological(messages: Message[]) {
  messages.sort((a, b) => a.time - b.time);
  for (let i = 0; i < messages.length; i++) {
    messages[i].starts = i === 0 || messages[i].time - messages[i - 1].time >= 3_600_000;
  }
}

// Merge only Telegram identities. A display name is neither unique nor stable.
// A missing message id is a position in one file, never a cross-file key.
export function mergeExports(input: Chat[], withinFile = false): Chat[] {
  const groups: Chat[][] = [],
    seen = new Map<string, Chat[]>();
  for (const chat of input) {
    if (!chat.identity) {
      groups.push([chat]);
      continue;
    }
    const key = JSON.stringify([chat.owner ?? "", chat.identity]);
    const group = seen.get(key);
    if (group) {
      group.push(chat);
      continue;
    }
    const bucket = [chat];
    seen.set(key, bucket);
    groups.push(bucket);
  }
  return groups.flatMap((group) => {
    if (group.length === 1) return group;
    const byId = new Map<string, Message>();
    const loose: Message[] = [];
    const names = new Map<string, string>();
    let skipped = 0;
    for (const chat of group) {
      skipped += chat.skipped;
      for (const [id, name] of chat.names) if (!names.has(id) || name !== id) names.set(id, name);
      for (const row of chat.messages) {
        if (row.generatedId) {
          loose.push(row);
          continue;
        }
        const old = byId.get(row.id);
        if (old) {
          // Incompatible authors in the same slot can mean unrelated
          // account exports from two people with the same contact.
          if (old.person !== row.person) {
            if (withinFile) throw new ImportError("author_conflict");
            return group;
          }
          skipped++;
          byId.set(row.id, revision(old, { ...row }));
        } else byId.set(row.id, row);
      }
    }
    let seq = 0;
    for (const row of loose) {
      while (byId.has("row:" + seq)) seq++;
      const id = "row:" + seq++;
      byId.set(id, { ...row, id });
    }
    const messages = [...byId.values()];
    chronological(messages);
    return [{ ...group[group.length - 1], messages, names, skipped }];
  });
}

export async function readExport(file: ExportSource): Promise<Chat[]> {
  if (file.size > MAX_LOCAL_BYTES) throw new ImportError("too_large");
  let data: unknown;
  try {
    const text = "contents" in file ? new TextDecoder().decode(file.contents) : await file.text();
    data = JSON.parse(text.replace(/^\uFEFF/, ""));
  } catch (error) {
    throw new ImportError(error instanceof SyntaxError ? "json" : "read");
  }
  if (Array.isArray(data)) data = { messages: data };
  if (!object(data)) throw new ImportError("schema");
  const entries = object(data.chats) ? data.chats.list : [data];
  if (!Array.isArray(entries)) throw new ImportError("schema");
  const result: Chat[] = [];
  const account = object(data.personal_information) && id(data.personal_information.user_id);
  const owner = account ? (/^\d+$/.test(account) ? "user" + account : account) : undefined;
  for (const item of entries as unknown[]) {
    if (!object(item) || !Array.isArray(item.messages)) continue;
    const fallback = entries.length === 1 ? file.name.replace(/\.json$/i, "") : `#${result.length + 1}`;
    const chat = parseChat(label(item.name) || fallback, item.messages);
    chat.owner = owner;
    chat.mode = label(item.type);
    if (id(item.id)) chat.identity = [chat.mode, id(item.id)].join("/");
    result.push(chat);
  }
  if (entries.length && !result.length) throw new ImportError("schema");
  if (!result.some((chat) => chat.messages.length)) throw new ImportError("empty");
  return result.length > 1 ? mergeExports(result, true) : result;
}
