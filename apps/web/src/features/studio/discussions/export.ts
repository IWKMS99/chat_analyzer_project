import { csvRecord } from "../../../shared/csv";
import type { Kind } from "../../../shared/message";
import { nameOf, type Source } from "../shared";
import { region } from "./reader";
import { replies } from "./replies";

export type ExportScope = { id: string; mode: "session" | "thread" | "answers"; gap: number };
export type FileType = "txt" | "csv";
type Options = ExportScope & {
  names: boolean;
  format: FileType;
  locale: "ru" | "en";
  kinds: Record<Kind, string>;
};

// Number only messages within the selected discussion. A parent in some other
// session is neither quoted nor identified. IDs and attachment paths stay local.
export function writeDiscussion({ chat }: Source, options: Options) {
  const graph = replies(chat);
  const pos = graph.positions.get(options.id);
  if (pos === undefined) throw Error("Missing discussion");
  const { start, end, indexes } = region(chat, pos, options);
  const count = indexes?.length ?? end - start + 1;
  const backrefs = indexes && new Map(indexes.map((index, i) => [index, i + 1]));
  const speakers = new Map<string, number>();
  const csv = options.format === "csv",
    ru = options.locale === "ru";
  const files: BlobPart[] = ["\uFEFF"];
  let chunk = csv
    ? csvRecord(
        ru
          ? ["Номер", "Время", "Автор", "Ответ на", "Тип", "Текст", "Расшифровка", "Реакции"]
          : ["Number", "Time", "Author", "Reply to", "Type", "Text", "Transcript", "Reactions"],
      ) + "\r\n"
    : "";
  for (let i = 0; i < count; i++) {
    const index = indexes ? indexes[i] : start + i;
    const m = chat.messages[index];
    if (!speakers.has(m.person)) speakers.set(m.person, speakers.size + 1);
    const who = options.names
      ? nameOf(chat, m.person).replace(/[\n\r]+/g, " ")
      : (ru ? "Участник " : "Person ") + speakers.get(m.person);
    const parent = graph.parent[index];
    const reply = backrefs ? backrefs.get(parent) : parent >= start ? parent - start + 1 : undefined;
    const time = new Date(m.time).toISOString().slice(0, 19).replace("T", " ");
    if (csv) {
      chunk +=
        csvRecord([i + 1, time, who, reply ?? "", m.kind, m.text, m.transcript ?? "", m.reactions]) + "\r\n";
    } else {
      const context = reply ? " ↳ #" + reply : "";
      const label = m.kind === "text" ? "" : " [" + options.kinds[m.kind] + "]";
      const text = [m.text, m.transcript].filter(Boolean).join("\r\n");
      chunk += "#" + (i + 1) + " · " + time + " · " + who + context + label + "\r\n" + text + "\r\n\r\n";
    }
    if (chunk.length >= 128 * 1024) {
      files.push(new Blob([chunk]));
      chunk = "";
    }
  }
  if (chunk) files.push(chunk);
  return new Blob(files, { type: csv ? "text/csv;charset=utf-8" : "text/plain;charset=utf-8" });
}
