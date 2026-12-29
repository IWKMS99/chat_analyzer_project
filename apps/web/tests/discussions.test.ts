import { describe, expect, it } from "vitest";
import type { Chat, Message } from "../src/shared/message";
import { discussions, LIST_SIZE, question, type Query } from "../src/features/studio/discussions/talks";
import { writeDiscussion } from "../src/features/studio/discussions/export";
import { activity, readDiscussion, PAGE } from "../src/features/studio/discussions/reader";
import { replies, thread } from "../src/features/studio/discussions/replies";
import { linkList, occurrences, urls } from "../src/features/studio/discussions/links";
import { demoFile } from "../fixtures/demo";
import { readExport } from "../src/features/local/parser";

function line(id: number, minute: number, patch: Partial<Message> = {}): Message {
  return {
    id: String(id),
    person: String(id % 2),
    kind: "text",
    text: "one",
    starts: false,
    reactions: 0,
    time: Date.UTC(2025, 3, 12, 23, 55) + minute * 60_000,
    ...patch,
  };
}

function source(messages: Message[]) {
  const chat: Chat = {
    messages,
    names: new Map([
      ["1", "Алёна"],
      ["0", "Илья"],
    ]),
    name: "demo",
    skipped: 0,
  };
  return { chat, chats: [chat], index: 0 };
}

function search(data: ReturnType<typeof source>, q: Partial<Query> = {}, offset = 0) {
  return discussions(data, { mode: "conversations", gap: 30, status: "all", sort: "peak", offset, ...q });
}

describe("Conversations", () => {
  it("joins across midnight, splits on the gap boundary and counts half-open ten-minute bursts", () => {
    const data = source([0, 1, 9, 10, 40, 41, 42, 43, 200].map((min, i) => line(i, min)));
    const r = search(data);
    expect(r.total).toBe(2);
    expect(r.items.map((i) => [i.id, i.size, i.peak, i.pause])).toEqual([
      ["4", 4, 4, 30 * 60_000],
      ["0", 4, 3, null],
    ]);
    expect(search(data, { gap: 60 }).items[0]).toMatchObject({ id: "0", size: 8, peak: 4, hotId: "4" });
    expect(search(data, { sort: "pause" }).items.map((item) => item.id)).toEqual(["4"]);
    expect(search(data, { from: "2025-04-13", to: "2025-04-13", gap: 60 }).items[0]).toMatchObject({
      id: "0",
      focus: "2",
      size: 8,
    });
  });
  it("combines criteria on a single message, keeps the whole conversation and searches transcripts", () => {
    const data = source([
      line(1, 0, { text: "ЭТО ещё здесь" }),
      line(2, 1, { kind: "voice", text: "", transcript: "Ёлка?" }),
      line(3, 2, { text: "фото", reactions: 9 }),
    ]);
    expect(search(data, { person: "алена", query: "елка" }).total).toBe(0);
    expect(search(data, { person: "0", query: "елка", kind: "voice" }).items[0]).toMatchObject({
      id: "1",
      focus: "2",
      size: 3,
      quote: { name: "Илья", text: "Ёлка?" },
    });
    expect(search(data, { query: "еще", person: "ЛЕН" }).total).toBe(1);
    expect(search(data, { sort: "reactions" }).items[0]).toMatchObject({
      reactions: 9,
      quote: { text: "фото" },
    });
    expect(search(data, { kind: "photo" }).total).toBe(0);
  });
  it("returns isolated pages and reorders when the sort changes", () => {
    const data = source(
      Array.from({ length: 24 }, (_, i) => line(i, Math.floor(i / 2) * 65 + (i % 2), { reactions: 24 - i })),
    );
    const first = search(data, { sort: "recent" }),
      next = search(data, { sort: "recent" }, LIST_SIZE);
    expect(first.items).toHaveLength(LIST_SIZE);
    expect(next.items).toHaveLength(12 - LIST_SIZE);
    expect(new Set([...first.items, ...next.items].map((m) => m.id)).size).toBe(12);
    expect(search(data, { sort: "reactions" }).items[0].id).toBe("0");
  });
  it("keeps empty time bins, includes the last message and opens the right page", () => {
    const data = source(Array.from({ length: 77 }, (_, i) => line(i, i < 55 ? i : i + 12)));
    const bins = activity(data.chat, 0, 76);
    expect(bins.length).toBeLessThanOrEqual(48);
    expect(bins.find((b) => !b.count)?.id).toBe("");
    expect(bins.reduce((sum, b) => sum + b.count, 0)).toBe(77);
    const slice = readDiscussion(data, { id: "0", mode: "session", gap: 30, focus: "61" });
    expect(slice?.offset).toBe(2 * PAGE);
    expect(slice?.rows.some((r) => r.id === slice.focus)).toBe(true);
    const context = readDiscussion(data, { id: "76", mode: "context" });
    expect(context?.rows).toHaveLength(PAGE);
    expect(context?.rows[PAGE - 1].id).toBe("76");
    expect(readDiscussion(data, { id: "999", mode: "thread" })).toBeNull();
    expect(readDiscussion(data, { id: "0", mode: "context", chat: 4 })).toBeNull();
  });
});

describe("Reply graph and questions", () => {
  it("follows branches in chronological order, skipping unrelated messages", () => {
    const data = source([
      line(1, 1, { text: "Пойдём?" }),
      line(2, 2, { replyId: "1" }),
      line(3, 2),
      line(4, 3, { replyId: "1" }),
      line(5, 4, { replyId: "2", text: "Термос" }),
    ]);
    expect([...thread(replies(data.chat), 0)]).toEqual([0, 1, 3, 4]);
    expect(search(data, { mode: "threads", sort: "longest", query: "термос" }).items[0]).toMatchObject({
      id: "1",
      size: 4,
      answers: 2,
      focus: "5",
    });
    const r = readDiscussion(data, { id: "5", mode: "thread" });
    expect(r?.rows.map((m) => m.id)).toEqual(["1", "2", "4", "5"]);
    expect(r?.rows[3].parent?.id).toBe("2");
    expect(r?.rows[0].answers).toBe(2);
    const direct = readDiscussion(data, { id: "1", mode: "answers" });
    expect(direct?.rows.map((row) => row.id)).toEqual(["1", "2", "4"]);
  });
  it("ignores cycles, missing targets, self-loops, generated IDs and future references", () => {
    const data = source([
      line(1, 0, { replyId: "2" }),
      line(2, 0, { replyId: "1" }),
      line(3, 0, { replyId: "3" }),
      line(4, 1, { generatedId: true }),
      line(5, 1, { replyId: "4" }),
      line(6, 2, { replyId: "9000" }),
    ]);
    expect(Array.from(replies(data.chat).parent)).toEqual([-1, 0, -1, -1, -1, -1]);
    expect(search(data, { mode: "threads", sort: "recent" }).total).toBe(1);
    expect(readDiscussion(data, { id: "4", mode: "context" })?.focus).toBe("4");
  });
  it("answers require a reply from a different ID even if two people share a name", () => {
    const data = source([
      line(1, 0, { text: "Да?" }),
      line(3, 1, { replyId: "1", text: "Да!" }),
      line(4, 2, { replyId: "3" }),
      line(6, 3, { text: "", kind: "voice", transcript: "Завтра？" }),
      line(7, 3, { replyId: "6" }),
      line(8, 4, { text: "Чай?" }),
      line(9, 15, { replyId: "8" }),
    ]);
    data.chat.names.set("1", "Илья");
    const list = (status: Query["status"]) =>
      search(data, { mode: "inquiries", sort: "slowest", status }).items;
    expect(list("open").map((item) => item.id)).toEqual(["1"]);
    expect(list("answered").map((item) => [item.id, item.wait])).toEqual([
      ["8", 660000],
      ["6", 0],
    ]);
    expect(readDiscussion(data, { id: "6", mode: "thread" })?.answerId).toBe("7");
    expect(question(line(0, 0, { text: "https://example.org/?page=2" }))).toBe(false);
    expect(question(line(0, 0, { text: "رائع؟ https://example.org/?page=2" }))).toBe(true);
  });
  it("reads a deep chain without recursion and keeps chats with identical IDs separate", () => {
    const data = source(Array.from({ length: 12000 }, (_, i) => line(i, i, { replyId: String(i - 1) })));
    const other = source([line(0, 0, { text: "other" })]);
    const chats = { ...data, chats: [data.chat, other.chat] };
    expect(readDiscussion(chats, { id: "11999", mode: "thread" })?.total).toBe(12000);
    const o = readDiscussion(chats, { id: "0", mode: "thread", chat: 1 });
    expect(o?.total).toBe(1);
    expect(o?.rows[0].text).toBe("other");
  });
});

describe("Shared links", () => {
  it("normalizes hosts but preserves distinct paths, queries, fragments and balanced brackets", () => {
    const links = urls(
      line(1, 1, {
        text: "(https://EXAMPLE.ORG/test(1)). t.me/one www.example.net/img! https://x.org/f?p=1#2",
        transcript: "https://x.org/f?p=1#3",
        links: ["https://example.org/test(1)", "https://example.org/other"],
      }),
    );
    expect(links.map((l) => l.url)).toEqual([
      "https://example.org/test(1)",
      "https://t.me/one",
      "https://www.example.net/img",
      "https://x.org/f?p=1#2",
      "https://x.org/f?p=1#3",
      "https://example.org/other",
    ]);
    expect(links[2].host).toBe("example.net");
  });
  it("rejects unsafe schemes, credentials, spaces and malformed URLs", () => {
    const row = line(1, 0, {
      links: [
        "file:///tmp",
        "javascript:alert(5)",
        "http://user:secret@example.com/f",
        "https://",
        "data:text/html,abc",
        "https://example.org/ bad",
        "ftp://example.org",
      ],
    });
    expect(urls(row)).toEqual([]);
  });
  it("counts each address once per message and finds the original sender and later mentions", () => {
    const url = "https://example.org/a";
    const data = source(
      Array.from({ length: 13 }, (_, i) =>
        line(i, i, {
          text: i === 5 ? "тропа" : "hello",
          links: [url, url, ...(i === 2 ? ["https://example.net/b"] : [])],
        }),
      ),
    );
    const q = { host: "", query: "", offset: 0, sort: "frequent" as const };
    expect(linkList(data, q).items[0]).toMatchObject({ first: { id: "0" }, count: 13 });
    expect(linkList(data, { ...q, query: "алена" }).total).toBe(1);
    expect(linkList(data, { ...q, query: "тропа" }).total).toBe(1);
    expect(linkList(data, { ...q, host: "example.net" }).total).toBe(1);
    expect(occurrences(data, { url, offset: 8 }).items.map((m) => m.id)).toEqual([
      "8",
      "9",
      "10",
      "11",
      "12",
    ]);
  });
  it("includes hidden Telegram links from the real demo importer", async () => {
    const chats = await readExport(demoFile());
    const data = { chats, chat: chats[0], index: 0 };
    const r = linkList(data, { host: "cafe.example.org", query: "", offset: 0, sort: "recent" });
    expect(r.items[0]).toMatchObject({
      url: "https://cafe.example.org/menu",
      first: { text: "Меню пекарни" },
    });
    expect(search(data).items[0]).toMatchObject({ peak: 20, size: 20 });
  });
});

describe("Saving a self-contained discussion", () => {
  const params = {
    gap: 30,
    names: false,
    locale: "ru" as const,
    kinds: {
      text: "Текст",
      photo: "Фото",
      voice: "Аудио",
      video: "Видео",
      file: "Файл",
      sticker: "Стикер",
      other: "Другое",
    },
  };
  it("downloads all pages of one branch, numbering only included parents", async () => {
    const rows = [line(1, 0, { text: "Начало" }), line(2, 1, { text: "За пределами ветки" })];
    for (let i = 3; i < 43; i++)
      rows.push(line(i, i, { replyId: i === 3 ? "1" : String(i - 1), text: "содержание " + i }));
    const file = writeDiscussion(source(rows), { ...params, id: "6", mode: "thread", format: "txt" });
    const text = await file.text();
    expect(text).toContain("содержание 42");
    expect(text).toContain("Участник 1 ↳ #1");
    expect(text).toContain("↳ #40");
    expect(text).not.toMatch(/За пределами|Алёна|Илья/);
  });
  it("keeps CSV text literal, drops paths and does not reveal external reply parents", async () => {
    const data = source([
      line(1, 0, { text: "secret" }),
      line(2, 80, {
        replyId: "1",
        text: '=X("test")',
        path: "private/photo.jpg",
        transcript: "вторая строка",
      }),
      line(3, 81, { text: "готово", replyId: "2" }),
    ]);
    const file = writeDiscussion(data, { ...params, id: "2", mode: "session", format: "csv", names: true });
    const csv = await file.text();
    expect(csv).toContain('"Илья","","text","\'=X(""test"")","вторая строка"');
    expect(csv).toContain('"Алёна","1","text"');
    expect(csv).not.toMatch(/secret|private/);
  });
});
