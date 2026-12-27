// Headless WebView contract test. Serve the production desktop build from a
// synthetic origin. Only the native path picker and Tauri transport are
// substituted. The SQLCipher engine and all UI/worker code are real.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";
import { mkdtemp, readFile, writeFile, rm } from "node:fs/promises";
import { basename, join, resolve, dirname, sep, extname } from "node:path";
import { chromium } from "playwright-core";

const dist = fileURLToPath(new URL("../dist-desktop/", import.meta.url));
const tmp = resolve(process.env.CHAT_QA_TMP || tmpdir());
const temp = await mkdtemp(join(tmp, "chat-analyzer-ui-"));
const fixture = join(temp, "result.json");
const seed = Array.from({ length: 17 }, (_, idx) => ({
  name: "Диалог " + (idx + 1),
  type: "personal_chat",
  id: 1400 + idx,
  messages: [1, 2, 3, 4].map((id) => ({
    id,
    date: "2025-0" + (id > 2 ? 4 : 1) + "-05T12:00:0" + id,
    from_id: "user" + (id % 2 === 0 ? 1 : 100 + idx),
    from: id % 2 === 0 ? "Арина" : "Фёдор " + (idx + 1),
    type: "message",
    text: id % 2 === 0 ? "Иду в парк" : "Идём в кафе в субботу",
    ...(id === 4
      ? { media_type: "voice_message", duration_seconds: 12, transcription: "Встречаемся утром" }
      : {}),
  })),
}));
await writeFile(fixture, JSON.stringify({ personal_information: { user_id: 1 }, chats: { list: seed } }));
const argv = process.argv.slice(2);
if (!argv.length) throw new Error("Provide the frozen executable or python and service.py");
const service = spawn(argv[0], [...argv.slice(1), join(temp, "library")], {
  windowsHide: true,
  stdio: ["pipe", "pipe", "inherit"],
});
const lines = createInterface({ input: service.stdout, crlfDelay: Infinity })[Symbol.asyncIterator]();
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || "chrome" });
const ctx = await browser.newContext({
  locale: "ru-RU",
  viewport: { width: 1280, height: 900 },
  reducedMotion: "reduce",
});
const p = await ctx.newPage();
const origin = "https://tauri.localhost";
const errors = [];
p.setDefaultTimeout(9000);
p.on("pageerror", (e) => errors.push(e.message));
await p.route("**/*", async (route) => {
  const url = new URL(route.request().url());
  const item = resolve(dist, "." + (url.pathname === "/" ? "/index.html" : url.pathname));
  if (url.origin !== origin || !item.startsWith(dist)) {
    errors.push("Unexpected resource");
    await route.abort();
    return;
  }
  const type = {
    ".js": "text/javascript",
    ".css": "text/css",
    ".html": "text/html",
    ".woff2": "font/woff2",
    ".svg": "image/svg+xml",
  }[extname(item)];
  await route.fulfill({ body: await readFile(item), contentType: type || "application/octet-stream" });
});
let queue = Promise.resolve();
await p.exposeFunction("rpc", (op, payload) => {
  if (op === "interrupt") {
    service.stdin.write("cancel\n");
    return;
  }
  const req = payload.request;
  assert.equal(op, "library");
  assert.ok(!("path" in req));
  assert.notEqual(req.op, "install");
  if (req.op === "import") req.path = fixture;
  return (queue = queue.then(async () => {
    service.stdin.write(JSON.stringify(req) + "\n");
    while (true) {
      const line = await lines.next();
      if (line.done) throw Error("Native engine exited");
      const res = JSON.parse(line.value);
      if (!res.progress) return res;
      await p.evaluate((data) => window.report?.({ payload: data }), res.progress);
    }
  }));
});
await p.addInitScript(() => {
  window.__TAURI__ = {
    core: {
      async invoke(op, args, options) {
        if (op === "save_output") {
          if (!(args instanceof Uint8Array)) throw Error("Native export must be bytes");
          window.output = {
            name: options.headers["x-export-name"],
            head: Array.from(args.slice(0, 4)),
            size: args.length,
          };
          if (window.failSave) throw "extension";
          return !window.cancelSave;
        }
        const reply = await window.rpc(op, args);
        if (reply?.error) throw reply.error;
        return reply?.ok;
      },
    },
    event: {
      async listen(_, cb) {
        window.report = cb;
        return () => delete window.report;
      },
    },
  };
});
const b = (name) => p.getByRole("button", { name, exact: typeof name === "string" });
const $ = (s) => p.locator(s);
const shot = async (name) => {
  if (process.env.CHAT_QA_SHOTS)
    await p.screenshot({
      path: join(process.env.CHAT_QA_SHOTS, name + ".jpg"),
      quality: 90,
      animations: "disabled",
    });
};
const side = (name) => $(".sidebar").getByRole("button", { name, exact: true }).click();
const pass = "Пример библиотеки " + Math.PI;
const unlock = async (password = pass) => {
  await $("input[name=password]").fill(password);
  if (await $("input[name=repeat]").count()) await $("input[name=repeat]").fill(password);
  await $(".unlock .primary").click();
};
const idle = () => $(".busy-pane").waitFor({ state: "hidden" });
try {
  await p.goto(origin + "/#library");
  await $(".unlock").waitFor();
  await unlock();
  await b("Выбрать файл").click();
  await $(".stored-list").waitFor();
  assert.equal(await $(".stored-label").count(), 12);
  await shot("library-list");
  await b("Импорт JSON").click();
  await $(".vault-notice").waitFor();
  assert.match(await $(".vault-notice").innerText(), /Добавлено сообщений\s*·\s*0/);
  assert.match(await $(".vault-notice").innerText(), /Без изменений\s*·\s*68/);
  const original = seed[0].messages[0];
  await writeFile(
    fixture,
    JSON.stringify({ ...seed[0], messages: [{ ...original, text: original.text + "!" }] }),
  );
  await b("Импорт JSON").click();
  await $(".vault-notice")
    .filter({ hasText: /Обновлено\s*·\s*1/ })
    .waitFor();
  await writeFile(fixture, JSON.stringify({ ...seed[0], messages: [{ ...original, from_id: "user9000" }] }));
  await b("Импорт JSON").click();
  await $(".vault [role=alert]").filter({ hasText: "разные авторы" }).waitFor();
  await shot("library-conflict");
  await $(".vault [role=alert] button").click();
  await writeFile(fixture, JSON.stringify({ personal_information: { user_id: 1 }, chats: { list: seed } }));
  await b("Импорт JSON").click();
  await $(".vault-notice")
    .filter({ hasText: /Обновлено\s*·\s*1/ })
    .waitFor();
  assert.match(await $(".vault-notice").innerText(), /Без изменений\s*·\s*67/);
  await b("Сводка").click();
  await $(".vault-summary").waitFor();
  assert.equal(await $(".vault-summary dd").first().innerText(), "68");
  await shot("library-summary");
  await b("Все чаты").click();
  await $(".directory-tools input").fill("Диалог 1");
  assert.equal(await $(".stored-label").count(), 9);
  await b(/Выбрать найденные/).click();
  await b(/Сводка/).click();
  await $(".date-fields").waitFor();
  assert.equal(await $(".vault-summary dd").first().innerText(), "36");
  await $(".account-bars input").press("Home");
  await $(".account-bars input").press("ArrowRight");
  assert.equal(await $(".date-fields input").last().inputValue(), "2025-02-28");
  assert.equal(await b("Открыть период").isDisabled(), true);
  await b("Всё время").click();
  await $(".account-bars input").press("Home");
  assert.equal(await $(".date-fields input").last().inputValue(), "2025-01-31");
  await b("Открыть период").click();
  await $(".scope").filter({ hasText: "Диалог" }).waitFor();
  await side("Весь архив");
  await $(".account-stats").waitFor();
  assert.equal(await $(".stats dd").first().innerText(), "18");
  console.log(
    "Paged directory, repeated import, all and partial summaries, date range and combined report passed",
  );
  await b("Поиск по чатам").click();
  await $("#across-search").fill("Какое кафе в субботу?");
  await b("Поиск по смыслу в библиотеке").click();
  await $("#library-question input").waitFor();
  assert.equal(await $("#library-question input").inputValue(), "Какое кафе в субботу?");
  await p.getByRole("checkbox", { name: "По смыслу" }).uncheck();
  await $("#library-question input").fill("Кафе");
  await b("Фильтры").click();
  await p.getByLabel("Автор", { exact: true }).fill("федор 3");
  await p.getByLabel("Начало периода").fill("2025-04-01");
  await b("Найти").click();
  await $(".hit").first().waitFor();
  assert.equal(await $(".hit").count(), 1);
  await shot("library-search");
  await $(".hit").first().click();
  await $("dialog .highlight").waitFor();
  await p.keyboard.press("Escape");
  await $(".vault nav").getByRole("button", { name: "Голосовые" }).click();
  await $(".hit").first().waitFor();
  assert.equal(await $(".hit").count(), 17);
  await $(".vault nav").getByRole("button", { name: "Чаты", exact: true }).click();
  await $(".stored-label").first().click();
  await $(".date-fields").waitFor();
  await b("Открыть период").click();
  await $(".scope").filter({ hasText: "Диалог" }).waitFor();
  await p.reload();
  await side("Библиотека");
  await $(".unlock").waitFor();
  assert.doesNotMatch(await $("body").innerText(), /Арина|Диалог 1/);
  await unlock();
  await $(".stored-list").waitFor();
  await p.evaluate(() => {
    const t = Date.now.bind(Date);
    Date.now = () => t() + 16 * 60 * 1000;
    window.dispatchEvent(new Event("focus"));
  });
  await $(".unlock").waitFor();
  assert.doesNotMatch(await $("body").innerText(), /Арина|Диалог 1/);
  await p.getByLabel("Выбор библиотеки").selectOption("2");
  await idle();
  await $("input[name=repeat]").waitFor();
  await unlock(pass + "2");
  await $(".empty-library").waitFor();
  assert.doesNotMatch(await $("body").innerText(), /Арина|Диалог 1/);
  await b("Заблокировать").click();
  await $(".unlock").waitFor();
  await side("Обзор");
  await $(".scope small").waitFor();
  const capture = async (action, pattern, signature) => {
    await p.evaluate(() => delete window.output);
    await action.click();
    await p.waitForFunction(() => !!window.output);
    const saved = await p.evaluate(() => window.output);
    assert.match(saved.name, pattern);
    assert.ok(saved.size > 100);
    assert.deepEqual(saved.head.slice(0, signature.length), signature);
  };
  await b("Экспорт отчёта").click();
  await b(/Итоги без имён/).click();
  await capture(b("Скачать PNG"), /^chat-summary\.png$/, [137, 80, 78, 71]);
  await p.evaluate(() => (window.failSave = true));
  await b("Скачать PNG").click();
  await b("Понятно").click();
  await p.evaluate(() => (window.failSave = false));
  await p.keyboard.press("Escape");
  await side("Воспоминания");
  await b("Книга").click();
  await b("Скачать книгу").click();
  await p.evaluate(() => (window.cancelSave = true));
  await capture(b(/Скачать PDF/), /^chat-book\.pdf$/, [37, 80, 68, 70]);
  await b(/Скачать PDF/).waitFor();
  await p.evaluate(() => (window.cancelSave = false));
  await capture(b(/Скачать PDF/), /^chat-book\.pdf$/, [37, 80, 68, 70]);
  await $("dialog").waitFor({ state: "hidden" });
  await side("Итоги");
  await b("Сохранить").click();
  await capture(b(/Все изображения/), /^chat-stories\.zip$/, [80, 75, 3, 4]);
  await $("dialog").waitFor({ state: "hidden" });
  await b("Сохранить").click();
  await capture(b(/Интерактивный альбом/), /^chat-stories\.html$/, [60, 33]);
  await $("dialog").waitFor({ state: "hidden" });
  console.log("Native PNG, PDF, ZIP and album export payloads and save error recovery passed");
  assert.deepEqual(errors, []);
  console.log(
    "Query handoff, native filters, media, reload, simulated idle lock and library isolation passed",
  );
} catch (error) {
  console.error(errors);
  await shot("library-error");
  throw error;
} finally {
  await browser.close();
  service.stdin.end();
  if (service.exitCode === null) await new Promise((ok) => service.once("close", ok));
  if (dirname(temp) === tmp && basename(temp).startsWith("chat-analyzer-ui-") && temp.startsWith(tmp + sep))
    await rm(temp, { recursive: true, force: true, maxRetries: 3 });
}
