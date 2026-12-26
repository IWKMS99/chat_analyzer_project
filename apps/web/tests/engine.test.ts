import { describe, expect, it, vi } from "vitest";
import example from "../../../examples/example_chat.json";
import { demoFile } from "../fixtures/demo";
import {
  LocalEngine,
  MAX_LOCAL_BYTES,
  MAX_PAGE_SIZE,
  type Filters,
  type Report,
  type Response,
} from "../src/features/local/engine";

function file(input: unknown): File {
  return new File([JSON.stringify(input)], "family.json");
}

function message(id: number, extra: Record<string, unknown> = {}) {
  return {
    type: "message",
    from: "Ada",
    from_id: "u1",
    text: "привет",
    date: "2024-01-01T00:00:00",
    id,
    ...extra,
  };
}

function unpack<T extends Response["type"]>(value: Response, type: T): Extract<Response, { type: T }> {
  expect(value.type).toBe(type);
  return value as Extract<Response, { type: T }>;
}

async function load(input: unknown) {
  const engine = new LocalEngine();
  const response = await engine.handle({
    type: "load",
    seq: 1,
    file: input instanceof File ? input : file(input),
  });
  const { info } = unpack(response, "info");
  expect(response.seq).toBe(1);
  const report = async (filters: Filters = {}) => {
    const response = await engine.handle({ type: "report", seq: 2, filters });
    return unpack(response, "report").report;
  };
  const search = async (filters: Filters = {}, offset = 0, limit = 50, oldest = true) => {
    const response = await engine.handle({ type: "search", seq: 3, filters, offset, limit, oldest });
    return unpack(response, "search");
  };
  return { engine, info, report, search };
}

function checkTotals(report: Report) {
  const sum = (numbers: number[]) => numbers.reduce((a, b) => a + b, 0);
  expect(sum(report.daily.map((day) => day.count))).toBe(report.total);
  expect(sum(report.heat.flat())).toBe(report.total);
  expect(sum(Object.values(report.kinds))).toBe(report.total);
  expect(sum(report.people.map((person) => person.count))).toBe(report.total);
  expect(sum(report.people.map((person) => person.words))).toBe(report.words);
  expect(sum(report.people.map((person) => person.replies))).toBe(report.replies);
  expect(sum(report.people.map((person) => person.reactions))).toBe(report.reactions);
  expect(sum(report.people.map((person) => person.media))).toBe(report.total - report.kinds.text);
}

describe("Telegram imports", () => {
  it("intersects a phrase, whole words and a specific emoji variant", async () => {
    const { search } = await load({
      messages: [
        message(1, { text: "спасибо за фото 👍" }),
        message(2, { text: "спасибо за фото 👍🏽" }),
        message(3, { text: "спасибо тебе 👍" }),
        message(4, { text: "фотограф спасибо за работу 👍" }),
      ],
    });
    const result = await search({ query: "за", word: "спасибо", withWords: ["фото"], emoji: "👍" });
    expect(result.rows.map((m) => m.id)).toEqual(["1"]);
  });
  it("uses the repository example and joins formatted text without injected spaces", async () => {
    const { info, report, search } = await load(example);
    expect(info.chats).toEqual([{ name: example.name, count: 4 }]);
    const result = await report();
    checkTotals(result);
    expect(result.streak).toBe(1);
    expect(result.reactions).toBe(2);
    expect((await search()).rows[2].text).toBe("Great. Please tag release as v0.1.0.");
  });

  it("accepts BOM, account exports and ID reuse across isolated chats", async () => {
    const input = {
      chats: {
        list: [
          { name: "Archived", messages: [message(0, { type: "service" })] },
          { name: "One", messages: [message(1), null, message(1), message(2, { text: "" })] },
          { name: "Two", messages: [message(1, { text: "new", from_id: "u2", reply_to_message_id: 2 })] },
        ],
      },
    };
    const { engine, info, search } = await load(new File(["\uFEFF", JSON.stringify(input)], "account.json"));
    expect(info.index).toBe(1);
    expect(info.skipped).toBe(3);
    expect(info.chats.map((c) => c.count)).toEqual([0, 1, 1]);
    expect((await search()).rows[0].text).toBe("привет");
    expect(await engine.handle({ type: "select", seq: 4, index: 2 })).toMatchObject({
      seq: 4,
      info: { index: 2 },
    });
    expect((await search()).rows[0]).toMatchObject({ id: "1", text: "new", person: "u2" });
    expect(await engine.handle({ type: "select", seq: 5, index: 0 })).toEqual({
      type: "error",
      seq: 5,
      code: "empty",
    });
    expect((await search()).rows[0].text).toBe("new");
  });

  it("does not merge homonyms or split one sender after a name change", async () => {
    const { info, report } = await load([
      message(1, { from: "First" }),
      message(2),
      message(3, { from_id: "u2" }),
      message(4, { from: null, from_id: "u3" }),
      message(5, { from: "Steve", from_id: undefined }),
    ]);
    expect(info.chats[0].name).toBe("family");
    expect(info.people).toHaveLength(4);
    expect((await report()).people[0]).toMatchObject({ id: "u1", name: "Ada", count: 2 });
  });

  it("includes captioned and captionless media, but ignores services and blanks", async () => {
    const media = [
      { photo: "(File not included)" },
      { media_type: "sticker", file: "a.webp" },
      { media_type: "voice_message" },
      { media_type: "video_message" },
      { file: "readme.md" },
      { poll: { question: "?" } },
      { media_type: "video_file", text: "семья" },
      { type: "service" },
      { text: "  " },
      { text: null },
    ];
    const { report, info, search } = await load(media.map((part, i) => message(i, { text: "", ...part })));
    expect(info.skipped).toBe(3);
    const result = await report();
    checkTotals(result);
    expect(result.words).toBe(1);
    expect(result.kinds).toEqual({ text: 0, voice: 1, sticker: 1, photo: 1, file: 1, video: 2, other: 1 });
    expect((await search({ kind: "video" })).total).toBe(2);
  });

  it("counts weighted reactions once without expanding counts or adding recent samples", async () => {
    const { report } = await load([
      message(1, { reactions: { results: [{ emoji: "😁", count: "10" }], recent: ["😁"] } }),
      message(2, {
        reactions: ["😁", { type: "paid", count: 2 }, { emoji: "a", count: 0 }, { emoji: "b", count: -1 }],
      }),
      message(3, { reactions: [{ reaction: "🧡", count: 1000000000 }] }),
    ]);
    const result = await report();
    checkTotals(result);
    expect(result.reactions).toBe(1000000013);
    expect(result.reactionTypes).toEqual([
      { label: "🧡", count: 1000000000 },
      { label: "😁", count: 11 },
      { label: "⭐", count: 2 },
    ]);
    expect(result.starred.map((row) => row.id)).toEqual(["3", "1", "2"]);
  });

  it("uses non-sensitive errors and keeps the last valid chat", async () => {
    const { engine, search } = await load([message(2)]);
    const oversized = { size: MAX_LOCAL_BYTES + 1, text: vi.fn() } as unknown as File;
    const unreadable = {
      size: 1,
      text: async () => {
        throw new Error("private detail");
      },
    } as unknown as File;
    for (const [bad, code] of [
      [new File(["private detail"], "private.json"), "json"],
      [file({ messages: "not an array" }), "schema"],
      [file([]), "empty"],
      [file([message(1, { date: "2024-02-31T11:00:00" })]), "empty"],
      [oversized, "too_large"],
      [unreadable, "read"],
    ] as const) {
      expect(await engine.handle({ type: "load", seq: 11, file: bad })).toEqual({
        type: "error",
        seq: 11,
        code,
      });
    }
    expect(oversized.text).not.toHaveBeenCalled();
    expect((await search()).rows[0].id).toBe("2");
  });
});

describe("Metrics and drill-down", () => {
  it("handles offsets, wall-clock dates, Unix seconds, leap day, gaps, inclusive filters and Monday midnight", async () => {
    const { info, report, search } = await load([
      message(1, { date: "2024-03-04T00:14:00", date_unixtime: "42" }),
      message(2, { date: "2024-03-01T23:59:59.999Z" }),
      message(3, { date: "2024-03-01T01:15:00+03:00" }),
      message(4, { date: undefined, date_unixtime: String(Date.UTC(2024, 1, 28) / 1000) }),
    ]);
    expect(info).toMatchObject({ from: "2024-02-28", to: "2024-03-04" });
    const result = await report();
    checkTotals(result);
    expect(result.daily.map(({ day }) => day)).toEqual([
      "2024-02-28",
      "2024-02-29",
      "2024-03-01",
      "2024-03-04",
    ]);
    expect(result.streak).toBe(3);
    expect(result.heat[0][0]).toBe(1);
    expect((await search({ weekday: 0, hour: 0 })).rows[0].id).toBe("1");
    expect((await report({ from: "2024-02-29", to: "2024-03-01" })).total).toBe(2);
  });

  it("resolves out-of-order replies in the unfiltered conversation, excludes self and missing targets from medians", async () => {
    const other = { from: "Tom", from_id: "u2" };
    const { report, search } = await load([
      message(4, { ...other, date: "2024-01-01T00:09:00", reply_to_message_id: 3 }),
      message(1),
      message(2, { ...other, date: "2024-01-01T00:00:30", reply_to: { message_id: "1" } }),
      message(3, { ...other, date: "2024-01-01T00:01:00", reply_to_message_id: 1 }),
      message(5, { ...other, date: "2024-01-01T01:09:00", reply_to_message_id: 99 }),
    ]);
    const filters = { person: "u2" };
    const result = await report(filters);
    checkTotals(result);
    expect(result.people[0]).toMatchObject({ count: 4, replies: 4, medianSec: 45, starts: 1 });
    expect(result.medianSec).toBe(45);
    expect(result.pairs).toEqual([{ source: "u2", target: "u1", count: 2 }]);
    expect((await search(filters)).rows[0].reply).toBe("привет");
    expect((await report({ person: "u1" })).medianSec).toBeNull();
  });

  it("separates substring searching from exact lexical tokens, groups compound emoji", async () => {
    const { report, search } = await load([
      message(1, { text: ["ИДЁМ ", { type: "bold", text: "в парк" }, " Парк 👨‍👩‍👧‍👦👍🏽🇪🇸1️⃣"] }),
      message(2, { text: "парковка https://example.com/парк" }),
      message(3, { text: "идём 👨‍👩‍👧‍👦" }),
    ]);
    const result = await report();
    expect(result.terms).toContainEqual({ label: "парк", count: 2 });
    expect(result.emojis.map((f) => f.label)).toEqual(["👨‍👩‍👧‍👦", "👍🏽", "🇪🇸", "1️⃣"]);
    expect(result.emojis[0].count).toBe(2);
    expect((await search({ word: "ПАРК" })).total).toBe(1);
    expect((await search({ query: "ПАРК" })).total).toBe(2);
    expect((await search({ query: ".*" })).total).toBe(0);
    expect((await report({ word: "идём", query: "парк" })).total).toBe(1);
  });

  it("returns honest empty results and bounded pages in either order", async () => {
    const { search, report } = await load(Array.from({ length: MAX_PAGE_SIZE + 1 }, (_, i) => message(i)));
    expect((await search({}, 0, 50000)).rows).toHaveLength(MAX_PAGE_SIZE);
    expect((await search({}, MAX_PAGE_SIZE - 1, 10, false)).rows.map((r) => r.id)).toEqual(["1", "0"]);
    expect((await search({}, 9876, 5, false)).rows).toEqual([]);
    expect((await search({}, 0, 1)).rows[0].id).toBe("0");
    const empty = await report({ person: "absent" });
    checkTotals(empty);
    expect(empty).toMatchObject({
      total: 0,
      words: 0,
      streak: 0,
      people: [],
      daily: [],
      medianSec: null,
      starred: [],
    });
  });

  it("reconciles the demo totals, chart drill-down and ranked messages with raw rows", async () => {
    const { report, search } = await load(demoFile());
    const result = await report();
    checkTotals(result);
    expect(result.starred).toHaveLength(5);
    expect(
      result.starred.every((row, i) => i === 0 || result.starred[i - 1].reactions >= row.reactions),
    ).toBe(true);
    for (const filters of [
      { hour: 19, weekday: 4 },
      { word: result.terms[0].label },
      { person: result.people[0].id },
    ]) {
      const filtered = await report(filters);
      checkTotals(filtered);
      expect(filtered.total).toBe((await search(filters)).total);
      if (filters.hour !== undefined) expect(filtered.total).toBe(result.heat[4][19]);
    }
  });
});
