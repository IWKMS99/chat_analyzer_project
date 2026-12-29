import { describe, expect, it } from "vitest";
import {
  LocalEngine,
  type Request,
  type Response,
  type SearchOrder,
  type Filters,
} from "../src/features/local/engine";

function line(id: number, day: number, who: string, text: string, other: Record<string, unknown> = {}) {
  return {
    id,
    from_id: who,
    from: who,
    text,
    date: new Date(Date.UTC(2025, 0, day, 4, id)).toISOString(),
    ...other,
  };
}
async function fixture(messages: ReturnType<typeof line>[]) {
  const engine = new LocalEngine();
  const file = new File([JSON.stringify({ name: "test", messages })], "chat.json");
  const run = async <T extends "compare" | "search" | "report">(req: Request & { type: T }) => {
    const res = await engine.handle(req);
    expect(res.type).toBe(req.type);
    return res as Extract<Response, { type: T }>;
  };
  expect((await engine.handle({ type: "load", file, seq: 1 })).type).toBe("info");
  return {
    compare: async (filters: Filters = {}) =>
      (
        await run({
          type: "compare",
          seq: 2,
          dates: { from: "2025-01-01", pivot: "2025-01-03", to: "2025-01-03" },
          filters,
        })
      ).result,
    find: async (order: SearchOrder, filters: Filters = {}, saved?: string[], offset = 0, limit = 35) =>
      run({ type: "search", seq: 3, order, filters, offset, limit, saved }),
    report: async (filters: Filters = {}) => (await run({ type: "report", seq: 4, filters })).report,
  };
}

describe("Changes between periods", () => {
  it("compares calendar days and word rates when sample sizes differ", async () => {
    const { compare } = await fixture([
      line(1, 1, "Ada", "ветер ветер"),
      line(2, 1, "Ada", "облако облако"),
      line(3, 1, "Eve", "кот кот кот кот"),
      line(4, 3, "Ada", "ветер кот"),
      line(5, 3, "May", "кошка ветер"),
      line(6, 4, "Mike", "ветер ветер ветер"),
    ]);
    const data = await compare();
    expect(data.before).toMatchObject({ active: 1, daily: 1.5, messages: 3, words: 8, median: null });
    expect(data.after).toMatchObject({ active: 1, daily: 2, messages: 2, words: 4, median: null });
    expect(data.terms.up.find((w) => w.key === "ветер")).toMatchObject({
      before: 250,
      after: 500,
      delta: 250,
    });
    expect(data.terms.down.find((w) => w.key === "кот")?.delta).toBe(-250);
    expect(data.authors.up.map((w) => w.key)).toEqual(["May"]);
    expect(data.authors.down[0]).toMatchObject({ key: "Eve", delta: -0.5 });
    expect((await compare({ person: "Ada" })).authors.up).toEqual([]);
  });
  it("checks the entire vocabulary even when a changed term never ranks in the top 100", async () => {
    const common = Array.from({ length: 115 }, (_, i) => "частотное" + i + " частотное" + i).join(" ");
    const { compare, report } = await fixture([
      line(1, 1, "a", common),
      line(2, 3, "a", common + " новинка"),
    ]);
    expect((await report()).terms.some((w) => w.label === "новинка")).toBe(false);
    expect((await compare()).terms.up[0].key).toBe("новинка");
  });
  it("does not invent a frequency for an empty period", async () => {
    const { compare } = await fixture([line(1, 1, "a", "пара слов")]);
    const r = await compare();
    expect(r.after).toMatchObject({ daily: 0, median: null });
    expect(r.terms).toEqual({ up: [], down: [] });
    expect(r.authors.down[0].delta).toBe(-0.5);
  });
});

describe("Message filters and sorting", () => {
  const rows = [
    line(1, 1, "a", "🎉 готовы?"),
    line(2, 1, "b", "да", { reply_to_message_id: 1, reactions: [{ emoji: "🎉", count: 9 }] }),
    line(3, 1, "a", "ответ себе", { reply_to_message_id: 1 }),
    line(4, 1, "c", "конечно", { reply_to_message_id: 1 }),
    line(5, 2, "b", "иду", { reply_to_message_id: 4, reactions: [{ emoji: "🎉", count: 2 }] }),
    line(6, 2, "b", "нет цели", { reply_to_message_id: 2020 }),
  ];
  it("distinguishes received reactions, literal emoji and replies to a specific person", async () => {
    const { find, report } = await fixture(rows);
    expect((await find("oldest", { emoji: "🎉" })).rows.map((m) => m.id)).toEqual(["1"]);
    expect((await find("recent", { reaction: "🎉" })).rows.map((m) => m.id)).toEqual(["5", "2"]);
    expect((await find("recent", { person: "b", replyTo: "a" })).rows.map((m) => m.id)).toEqual(["2"]);
    expect((await report({ replyTo: "a" })).total).toBe(2);
  });
  it("keeps rankings stable across pages, saved sets, report reads and filter changes", async () => {
    const { find, report } = await fixture(rows);
    expect((await find("answers", {}, undefined, 0, 1)).rows[0]).toMatchObject({ id: "1", answers: 2 });
    expect((await find("answers", {}, undefined, 1, 1)).rows[0]).toMatchObject({ id: "4", answers: 1 });
    expect((await find("reactions")).rows[0]).toMatchObject({ id: "2", reactions: 9 });
    expect((await find("recent", {}, ["1", "5"])).rows.map((m) => m.id)).toEqual(["5", "1"]);
    expect((await find("recent", {}, [])).total).toBe(0);
    expect((await report({ person: "b" })).total).toBe(3);
    expect((await find("oldest")).rows.map((m) => m.id)).toEqual(["1", "2", "3", "4", "5", "6"]);
    expect((await find("answers", { person: "c" })).rows[0].answers).toBe(1);
  });
});
