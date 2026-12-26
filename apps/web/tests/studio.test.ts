import { describe, expect, it } from "vitest";
import { demoFile } from "../fixtures/demo";
import { LocalEngine } from "../src/features/local/engine";
import { readExport } from "../src/features/local/parser";
import { runStudy } from "../src/features/studio/study";
import { modes, questions } from "../src/features/studio/questions";
import { duet, connections, compareChats } from "../src/features/studio/dialogue";
import { recognition } from "../src/features/studio/recognition";
import { account, findAcross, voiceNotes } from "../src/features/studio/account";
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
describe("stories and archive data", () => {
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
