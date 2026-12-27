import { describe, expect, it } from "vitest";
import base from "../../../tests/fixtures/import/base.json";
import conflict from "../../../tests/fixtures/import/conflict.json";
import within from "../../../tests/fixtures/import/conflict-within.json";
import edits from "../../../tests/fixtures/import/edits.json";
import { LocalEngine } from "../src/features/local/engine";
import { mergeExports, readExport } from "../src/features/local/parser";
import { sayings } from "../src/features/studio/memories";
import { findAcross, voiceNotes } from "../src/features/studio/account";

const file = (input: unknown) => new File([JSON.stringify(input)], "result.json");
const account = (user_id: number, ...list: unknown[]) => ({
  personal_information: { user_id },
  chats: { list },
});
const load = async (input: unknown) => readExport(file(input));

describe("shared Telegram import fixtures", () => {
  it("applies the last revision from one author and counts every superseded record once", async () => {
    const [chat] = await load(edits);
    expect(chat.skipped).toBe(2);
    expect(chat.messages.map((m) => [m.id, m.text])).toEqual([
      ["1", "edited"],
      ["2", "ёлка"],
      ["3", ""],
    ]);
    const [merged] = mergeExports([...(await load(base)), chat]);
    expect(merged.skipped).toBe(3);
    expect(merged.messages).toEqual(chat.messages);
    expect(mergeExports([chat, chat])[0].messages).toEqual(chat.messages);
  });

  it("keeps separate files apart when the author changes, even if owner data is incomplete", async () => {
    for (const [first, second] of [
      [base, conflict],
      [base, account(1, conflict)],
      [account(1, base), account(1, conflict)],
      [account(1, base), account(2, base)],
    ]) {
      const chats = mergeExports([...(await load(first)), ...(await load(second))]);
      expect(chats.map((c) => c.messages.length)).toEqual([1, 1]);
    }
  });

  it("rejects conflicting authors within a file without replacing a previously loaded report", async () => {
    const engine = new LocalEngine();
    await engine.handle({ type: "load", seq: 1, file: file(base) });
    for (const data of [within, account(1, base, conflict)]) {
      expect(await engine.handle({ type: "load", seq: 2, file: file(data) })).toEqual({
        type: "error",
        seq: 2,
        code: "author_conflict",
      });
    }
    expect(
      await engine.handle({ type: "search", seq: 3, filters: {}, offset: 0, limit: 10, oldest: true }),
    ).toMatchObject({ type: "search", total: 1, rows: [{ person: "user1", text: "alpha" }] });
  });

  it("retains a missing attachment on edit but never transfers words to a replacement recording", async () => {
    const voice = { ...edits.messages[4], file: "voice_messages/1.ogg", duration_seconds: 5 };
    const bare = { ...voice, file: undefined, transcription: undefined, duration_seconds: undefined };
    const data = await load([voice, bare]);
    expect(data[0].messages[0]).toMatchObject({
      path: voice.file,
      seconds: 5,
      transcript: voice.transcription,
    });
    const [changed] = await load([voice, { ...bare, file: "voice_messages/2.ogg" }]);
    expect(changed.messages[0].transcript).toBeUndefined();
    expect(changed.messages[0].seconds).toBeUndefined();
  });

  it("never coalesces a missing message ID with a real string ID or another missing ID", async () => {
    const raw = { ...base.messages[0], id: undefined };
    const [chat] = await load([raw, { ...raw, id: "row:0" }, raw]);
    expect(new Set(chat.messages.map((row) => row.id)).size).toBe(3);
  });

  it("searches folded Russian, links and transcripts without changing source text", async () => {
    const chats = await load(edits);
    const engine = new LocalEngine();
    await engine.handle({ type: "load", seq: 1, file: file(edits) });
    for (const query of ["елка", "ЁЛКА", "words", "🎉", "example.test/trip"]) {
      expect(findAcross({ chats, chat: chats[0], index: 0 }, { query, exact: true }).total).toBe(1);
      expect(
        await engine.handle({
          type: "search",
          seq: 2,
          filters: { query },
          offset: 0,
          limit: 10,
          oldest: true,
        }),
      ).toMatchObject({ type: "search", total: 1 });
    }
    const source = { chats, chat: chats[0], index: 0 };
    expect(sayings(source, { phrase: "ЕЛКА" })[0].first.text).toBe("ёлка");
    const [voice] = await load([{ ...edits.messages[4], transcription: "Ёлка" }]);
    expect(voiceNotes({ chat: voice, chats: [voice], index: 0 }, { query: "елка" }).hits).toBe(1);
    expect(chats[0].messages[1].text).toBe("ёлка");
  });
});
