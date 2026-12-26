// From the repository root: node apps/web/tests/load.bench.mjs [--large]
// Single-run smoke benchmark. Times cover engine work in Node, not browser rendering.
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

function syntheticExport(count) {
  const parts = ['{"name":"Synthetic group","messages":['];
  const start = Date.UTC(2025, 0, 1);
  for (let offset = 0; offset < count; offset += 1000) {
    const batch = Array.from({ length: Math.min(count - offset, 1000) }, (_, index) => {
      const id = offset + index;
      const text = "Going for dinner tomorrow evening ☀️ " + id;
      return {
        id,
        type: "message",
        from: "member" + (id % 15),
        from_id: "user" + (id % 15),
        date: new Date(start + id * 30_000).toISOString().slice(0, 19),
        text,
        text_entities: [{ type: "plain", text }],
        reply_to_message_id: id > 0 && id % 3 === 0 ? id - 1 : undefined,
        reactions: id % 7 === 0 ? [{ type: "emoji", count: 3, emoji: "👍" }] : undefined,
      };
    });
    if (offset) parts.push(",");
    parts.push(JSON.stringify(batch).slice(1, -1));
  }
  parts.push("]}");
  return new File(parts, "group.json");
}

// Load the same TypeScript used by the worker, without building or serving the UI.
const vite = await createServer({
  root: fileURLToPath(new URL("../", import.meta.url)),
  configFile: false,
  server: { middlewareMode: true, hmr: false },
  optimizeDeps: { noDiscovery: true },
});
try {
  const { LocalEngine } = await vite.ssrLoadModule("/src/features/local/engine.ts");
  const engine = new LocalEngine();
  const count = process.argv.includes("--large") ? 400_000 : 100_000;
  const file = syntheticExport(count);
  console.log(process.version, count, "messages,", (file.size / 2 ** 20).toFixed(2), "MiB");
  async function run(label, request) {
    console.time(label);
    const response = await engine.handle({ seq: 1, ...request });
    console.timeEnd(label);
    assert.notEqual(response.type, "error", response.code);
    return response;
  }
  const { info } = await run("Import", { type: "load", file });
  assert.equal(info.chats[0].count, count);
  const { report } = await run("Full report", { type: "report", filters: {} });
  assert.equal(report.total, count);
  assert.equal(report.medianSec, 30);
  assert.equal(report.reactions, 3 * Math.ceil(count / 7));
  const one = await run("One participant", { type: "report", filters: { person: "user0" } });
  assert.equal(one.report.total, Math.ceil(count / 15));
  const search = { type: "search", filters: { query: "dinner" }, oldest: false, offset: 0, limit: 25 };
  const first = await run("Text search", search);
  assert.equal(first.total, count);
  const last = await run("Last page", { ...search, offset: count - search.limit });
  assert.equal(last.rows.at(-1).id, "0");
  console.log(
    "Peak process RSS including synthetic data and Vite:",
    Math.round(process.resourceUsage().maxRSS / 1024),
    "MiB",
  );
} finally {
  await vite.close();
}
