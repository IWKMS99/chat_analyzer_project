import { describe, expect, it } from "vitest";
import { demoFile } from "../fixtures/demo";
import { LocalEngine } from "../src/features/local/engine";
import { readExport, mergeExports } from "../src/features/local/parser";
import { runStudy } from "../src/features/studio/study";
import { MAX_LOCAL_BYTES, prepareInputs } from "../src/features/local/input";
import { modes, questions } from "../src/features/studio/questions";
import { duet, connections, compareChats } from "../src/features/studio/dialogue";
import { recognition } from "../src/features/studio/recognition";
import { account, findAcross, voiceNotes, understand } from "../src/features/studio/account";
import { book, calendar, remember, sayings } from "../src/features/studio/memories";
import { excerpt } from "../src/features/studio/shared";

const msg = (id: number, author: string, date: string, text: string, extra: object = {}) => ({
  id,
  from_id: author,
  from: author,
  date,
  text,
  ...extra,
});
const dataset = {
  personal_information: { user_id: 123 },
  chats: {
    list: [
      {
        name: "Семья",
        type: "personal_chat",
        id: 42,
        messages: [
          msg(1, "user123", "2024-01-02T08:01:00", "Доброе утро! Пон, поехали? ❤️"),
          msg(2, "Лия", "2024-01-02T08:02:00", "Пон! Где встречаемся?", { reply_to_message_id: 1 }),
          msg(3, "Лия", "2024-01-02T08:03:00", "Кофейня рядом с домом", {
            reactions: [{ emoji: "😂", count: 4 }],
          }),
          msg(4, "user123", "2024-01-02T23:20:00", "Спокойной ночи"),
          msg(5, "Лия", "2024-02-10T11:00:00", "пон", {
            media_type: "voice_message",
            file: "voice_messages/one.ogg",
            duration_seconds: 68,
            transcription: "Нам надо забрать фотографии",
          }),
          msg(6, "user123", "2024-02-10T11:10:00", "", {
            media_type: "voice_message",
            reply_to_message_id: 5,
          }),
        ],
      },
      {
        name: "Проект",
        id: 312,
        messages: [
          msg(1, "Ира", "2025-02-01T12:00:00", "Ужин будет в кафе «Лента» в центре"),
          msg(2, "Ира", "2025-02-01T12:00:01", "План проекта https://example.org/roadmap"),
        ],
      },
    ],
  },
};
async function context(source: unknown = dataset) {
  const chats = await readExport(
    source instanceof File ? source : new File([JSON.stringify(source)], "my.json"),
  );
  return { chats, chat: chats[0], index: 0 };
}
describe("standalone import", () => {
  it("guards the whole batch before reading and ignores a superseded selection", async () => {
    let read = false;
    const file = {
      size: MAX_LOCAL_BYTES,
      arrayBuffer: async () => {
        read = true;
        return new ArrayBuffer(0);
      },
    } as File;
    const small = new File(["123"], "a.json");
    expect(await prepareInputs([file, small], () => true)).toEqual({ error: "too_large" });
    expect(read).toBe(false);
    expect(await prepareInputs([file], () => false)).toBeUndefined();
    expect(read).toBe(false);
    expect(await prepareInputs([file], () => true)).toEqual({ error: "read" });
  });
  it("moves offline bytes to the same parser, including UTF-8 and BOM", async () => {
    const batch = await prepareInputs(
      [new File(["\ufeff" + JSON.stringify(dataset)], "archive.json")],
      () => true,
    );
    const first = batch!.files![0];
    const incoming = structuredClone(first, { transfer: [first.contents] });
    expect(first.contents.byteLength).toBe(0);
    const parsed = await readExport(incoming);
    expect(parsed[0].name).toBe("Семья");
    expect(parsed[0].messages[0].text).toContain("❤️");
  });
});

describe("stories and archive data", () => {
  it("keeps private strings and ambiguous duplicates out of game prompts", async () => {
    const texts = [
      "Солнечная погода",
      "Едем с ночёвкой",
      "Шоколадный торт",
      "Едем  с\nночевкой",
      "Почта foo@example.org",
      "Всё на example.com/x",
      "номер ١٢٣ – ٤٥٦",
      "мой код １２３-４５６",
      "личное @john",
      "ПАРОЛЬ для двери",
      "Контакт +1 (555) 12-34",
      "Ещё один участник",
    ];
    const src = await context({
      messages: texts.map((text, i) =>
        msg(i + 1, i === texts.length - 1 ? "@hidden" : "A" + (i % 3), "2024-01-02T08:01:00", text),
      ),
    });
    const play = questions(src, {
      mode: "author",
      seed: 152,
      rounds: 12,
      exclude: ["пароль"],
      muted: [],
      hideLinks: true,
    });
    expect(play.eligible).toBe(4);
    expect(play.deck.map((q) => q.text).sort()).toEqual([texts[0], texts[2]].sort());
  });
  it("preserves identity, durations, relative media and transcriptions through the worker", async () => {
    const engine = new LocalEngine();
    expect(
      await engine.handle({ seq: 0, type: "load", file: new File([JSON.stringify(dataset)], "a.json") }),
    ).toMatchObject({ type: "info", info: { owner: "user123" } });
    expect(
      await engine.handle({
        seq: 1,
        type: "search",
        filters: { query: "фотографии" },
        offset: 0,
        limit: 20,
        oldest: true,
      }),
    ).toMatchObject({ type: "search", total: 1, rows: [{ id: "5", seconds: 68 }] });
    expect(
      await engine.handle({ seq: 2, type: "study", request: { op: "voiceNotes", args: {} } }),
    ).toMatchObject({
      type: "study",
      result: {
        total: 2,
        totalTime: 68,
        withLength: 1,
        withText: 1,
        longest: { id: "5", path: "voice_messages/one.ogg" },
      },
    });
  });
  it("checks both directions, inactivity, usual hours and exact month sums", async () => {
    const c = await context();
    const d = duet(c, { a: "user123", b: "Лия" });
    expect(d.people[0]).toMatchObject({
      total: 3,
      starts: 2,
      goodMorning: 1,
      goodNight: 1,
      hearts: 1,
      questions: 1,
      median: 600,
    });
    expect(d.people[1]).toMatchObject({
      total: 3,
      starts: 1,
      revivals: 1,
      median: 60,
      maxBurst: 2,
      voice: 1,
      seconds: 68,
    });
    expect(d.months.map((x) => x.counts)).toEqual([
      [2, 2],
      [1, 1],
    ]);
    expect(d.jointDays).toEqual(2);
    expect(d.overlap).toBeCloseTo(2 / 3);
    const n = connections(c, {});
    expect(n.edges).toEqual([
      { from: "Лия", to: "user123", count: 1, example: "2" },
      { from: "user123", to: "Лия", count: 1, example: "6" },
    ]);
    expect(n.frames.flatMap((f) => f.edges).reduce((s, e) => s + e[1], 0)).toBe(2);
    expect(n.frames.flatMap((f) => f.counts).reduce((s, e) => s + e, 0)).toBe(6);
  });
  it("traces exact terms with all authors and gaps, bookmarks and memories", async () => {
    const c = await context();
    const result = sayings(c, { phrase: "Пон" })[0];
    expect(result).toMatchObject({
      count: 3,
      people: 2,
      peak: "2024-01",
      first: { id: "1" },
      returnId: "5",
      gap: 39,
    });
    expect(result.adopted[1].id).toBe("2");
    expect(sayings(c, { phrase: "по" })).toEqual([]);
    expect(remember(c, { day: "2024-01-02" }).total).toBe(4);
    const view = calendar(c, {});
    expect(view.days.map((d) => d.count)).toEqual([4, 2]);
    expect(view.events.find((e) => e.key === "return")?.message.id).toBe("5");
    const album = book(c, { saved: ["3", "6"] });
    expect(album.sections.find((e) => e.key === "moments")?.lines.map((r) => r.id)).toEqual(["3", "6"]);
    expect(excerpt(c, { chat: 1, id: "1" }).rows[0].name).toEqual("Ира");
  });
  it("separates direct conversations, domains and cross-chat context", async () => {
    const c = await context();
    expect(account(c, {})).toMatchObject({
      total: 8,
      days: 3,
      people: 2,
      sent: 3,
      domains: [{ label: "example.org", count: 1 }],
    });
    expect(account(c, { year: 2024, sentOnly: true })).toMatchObject({
      total: 3,
      sent: 3,
      media: { voice: 1 },
    });
    expect(compareChats(c, { left: 1, right: 0 }).map((x) => x.count)).toEqual([2, 6]);
    expect(findAcross(c, { query: "Кто посоветовал ресторан в феврале 2025?" }).rows[0]).toMatchObject({
      chat: 1,
      message: { id: "1" },
    });
    expect(findAcross(c, { query: "ссылку на план" }).rows[0].message.id).toBe("2");
    expect(findAcross(c, { query: "дом", exact: true }).total).toBe(1);
    expect(voiceNotes(c, { query: "фотогра" }).hits).toBe(1);
  });
  it("wraps a selected year with tied metrics and no imaginary speech duration", async () => {
    const c = await context(),
      r = recognition(c, { year: 2024 });
    expect(r).toMatchObject({
      peak: 4,
      total: 6,
      first: { id: "1" },
      last: { id: "6" },
      seconds: 68,
      voices: 2,
      known: 1,
      streak: 1,
    });
    expect(r.awards.find((a) => a.key === "comic")).toMatchObject({ winner: "Лия", value: 4 });
    expect(r.awards.find((a) => a.key === "fast")).toBeUndefined();
    expect(recognition(c, { year: 2031 }).total).toBe(0);
    expect(runStudy({ op: "excerpt", args: { id: "bad" } }, c.chats, 0)).toMatchObject({ rows: [] });
  });
  it("builds verifiable rounds for all modes while honoring host exclusions", async () => {
    const c = await context(demoFile());
    expect(c.chats.length).toBeGreaterThan(2);
    for (const mode of modes) {
      const r = questions(c, {
        mode,
        seed: 555,
        rounds: 6,
        exclude: ["фото"],
        muted: ["user3"],
        hideLinks: true,
      });
      expect(r.deck.length, mode).toBeGreaterThan(0);
      for (const q of r.deck) {
        expect(q.answers.length).toBeGreaterThan(1);
        expect(new Set(q.answers).size).toEqual(q.answers.length);
        expect(q.correct).toBeGreaterThanOrEqual(0);
        expect(q.correct).toBeLessThan(q.answers.length);
        expect(JSON.stringify(q).toLowerCase()).not.toContain("фото");
        expect(q.by).not.toBe("Артём Ким");
        expect(c.chat.messages.some((row) => row.id === q.id)).toBe(true);
      }
    }
  });
});

describe("overlapping exports and search context", () => {
  it("combines only equal Telegram identities, updates edits and recalculates gaps", async () => {
    const room = { id: 42, name: "План", type: "personal_chat" };
    const original = {
      ...room,
      messages: [
        msg(17, "a", "2025-05-01T08:30:00", "Ранний черновик"),
        msg(22, "b", "2025-05-01T10:10:00", "Потом"),
      ],
    };
    const revision = {
      ...room,
      name: "Готово",
      messages: [
        msg(17, "a", "2025-05-01T08:30:00", "Договорились"),
        msg(19, "a", "2025-05-01T09:20:00", "Приду"),
      ],
    };
    const file = (data: unknown) => new File([JSON.stringify(data)], "result.json");
    const worker = new LocalEngine();
    const res = await worker.handle({
      type: "load",
      seq: 0,
      file: file(original),
      extra: [file(revision), file({ ...original, id: 876 })],
    });
    expect(res).toMatchObject({
      type: "info",
      info: {
        chats: [
          { name: "Готово", count: 3 },
          { name: "План", count: 2 },
        ],
        skipped: 1,
      },
    });
    const [chat] = mergeExports([...(await context(original)).chats, ...(await context(revision)).chats]);
    expect(chat.messages.map((row) => [row.text, row.starts])).toEqual([
      ["Договорились", true],
      ["Приду", false],
      ["Потом", false],
    ]);
    const [known] = mergeExports([
      ...(await context(original)).chats,
      ...(await context({ ...original, messages: [{ ...original.messages[0], id: undefined }] })).chats,
    ]);
    expect(known.messages).toHaveLength(3);
    expect(new Set(known.messages.map((m) => m.id)).size).toBe(3);
    expect(
      mergeExports([
        { ...chat, owner: "user1" },
        { ...chat, owner: "user2" },
      ]),
    ).toHaveLength(2);
    expect(
      mergeExports([
        { ...chat, identity: undefined },
        { ...chat, identity: undefined },
      ]),
    ).toHaveLength(2);
  });
  it("never assigns a two-author conversation to a stranger or counts another year as silence", async () => {
    const c = await context();
    const a = account(c, { year: 2024 });
    expect(a.inactive).toEqual([]);
    c.chats[0].names = new Map([
      ["user123", "A"],
      ["Лия", "B"],
    ]);
    const asOther = account(c, { person: "Ира" });
    expect(asOther.frames[0].ranks.map((x) => x.name).sort()).toEqual(["A", "B"]);
    c.chats[1].owner = "user999";
    expect(account(c, {})).toMatchObject({ multipleOwners: true, owner: undefined, sent: 0 });
  });
  it("recognises month words, not matching substrings, and requires the topic of a link", async () => {
    expect(understand("В мае?")).toMatchObject({ month: 5, terms: [] });
    expect(understand("Что было 1 мая 2025?")).toMatchObject({ month: 5, year: "2025", terms: [] });
    for (const term of ["майка", "мартин", "tomayto", "смайлик", "Смартфон", "маяк"])
      expect(understand(term).month).toBe(0);
    const c = await context();
    expect(findAcross(c, { query: "Найди ссылку на афишу" }).total).toBe(0);
    expect(findAcross(c, { query: "Найди ссылки" }).total).toBe(1);
    expect(
      findAcross(c, {
        query: "",
        author: "лИ",
        from: "2024-02-10",
        to: "2024-02-10",
        kind: "voice",
      }).rows.map((x) => x.message.id),
    ).toEqual(["5"]);
  });
});

describe("inactive periods and complete sayings", () => {
  it("keeps silent months in a timeline but not the active-day count", async () => {
    const c = await context({
      messages: [
        msg(1, "Илья", "2024-12-22", "Снова за туманом"),
        msg(2, "Луна", "2025-03-02", "Снова за туманом!", { reply_to_message_id: 1 }),
      ],
    });
    const summary = account(c, {});
    expect(summary.frames.map((f) => f.count)).toEqual([1, 0, 0, 1]);
    expect(summary.days).toBe(2);
    expect(duet(c, { a: "Илья", b: "Луна" }).months.map((m) => m.counts)).toEqual([
      [1, 0],
      [0, 0],
      [0, 0],
      [0, 1],
    ]);
    expect(connections(c, {}).frames.map((f) => f.month)).toEqual([
      "2024-12",
      "2025-01",
      "2025-02",
      "2025-03",
    ]);
    const data = recognition(c, {});
    expect(data.daily.reduce((a, b) => a + b, 0)).toBe(2);
    expect(data.density.reduce((a, b) => a + b, 0)).toBe(2);
    expect(data.peakHours.reduce((a, b) => a + b, 0)).toBe(data.peak);
    expect(data.leader).toBeUndefined();
  });
  it("keeps one count per message, preserves prepositions and both ends of a phrase", async () => {
    const c = await context({
      messages: [
        msg(1, "А", "2025-05-02", "У входа в парк! У входа в парк!"),
        msg(2, "Б", "2025-05-03", "У входа в парк?"),
        msg(3, "Б", "2025-05-03", "У входа в парк. Пойдём домой."),
        msg(4, "А", "2025-08-02", "У входа в парк"),
      ],
    });
    const found = sayings(c, {});
    expect(found.find((r) => r.term === "у входа в парк")).toMatchObject({
      whole: 4,
      count: 4,
      people: 2,
      first: { id: "1" },
      lastId: "4",
      returnId: "4",
    });
    expect(found.find((r) => r.term === "входа в парк")).toBeUndefined();
  });
});
