import { strict as assert } from "node:assert";
import { readFile } from "node:fs/promises";
import { checkExplorer } from "./explorer.mjs";
import { launchBrowser } from "./browser.mjs";

const app = new URL("../dist-offline/index.html", import.meta.url).href;
const browser = await launchBrowser();
const ctx = await browser.newContext({
  offline: true,
  locale: "ru-RU",
  viewport: { width: 1360, height: 900 },
});
const errors = [],
  outbound = [];
ctx.on("request", (req) => {
  if (/^https?:/.test(req.url())) outbound.push(req.url());
});
ctx.on("page", (page) => {
  page.on("pageerror", (err) => errors.push(err.message));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });
});
const p = await ctx.newPage();
p.setDefaultTimeout(14000);
const $ = (selector) => p.locator(selector);
const b = (name) => p.getByRole("button", { name, exact: typeof name === "string" });
const jump = async (hash, selector) => {
  await p.evaluate((h) => {
    location.hash = h;
    window.scrollTo(0, 0);
  }, hash);
  await $(selector).first().waitFor();
};
const number = async (loc) => Number((await loc.innerText()).replace(/\D/g, ""));
const close = async () => {
  await p.keyboard.press("Escape");
  await $("dialog[open]").waitFor({ state: "hidden" });
};
const save = async (start, expected) => {
  const [dl] = await Promise.all([p.waitForEvent("download", { timeout: 30000 }), start()]);
  assert.match(dl.suggestedFilename(), expected);
  const bytes = await readFile(await dl.path());
  assert.ok(
    bytes.length > (dl.suggestedFilename() === "chat-book.html" ? 1800 : 5000),
    dl.suggestedFilename(),
  );
  return bytes;
};
const upload = async (files) => {
  await b("Открыть чат").click();
  await $("dialog input[type=file]").setInputFiles(
    files.map((data, i) => ({
      name: "chat" + i + ".json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(data)),
    })),
  );
};
const first = () => $(".stats dd").first();
try {
  await p.goto(app);
  const primary = await number(first());
  await b("Участники").click();
  await b("Вдвоём").click();
  await $(".duo-list").waitFor();
  const previous = await $(".partner select").first().inputValue();
  await b("Поменять местами").click();
  assert.equal(await $(".partner select").last().inputValue(), previous);
  await $(".monthly-bars .chart-cursor").press("Home");
  assert.equal(await $(".monthly-bars .chart-cursor").inputValue(), "0");
  await b("Карта связей").click();
  await $(".map-user").nth(1).press("Enter");
  await $(".map-user[aria-pressed=true]").waitFor();
  await b("Предыдущий период").click();
  await $(".edge-list button").first().click();
  await $("dialog .highlight").waitFor();
  await close();
  await b("Все связи").click();
  console.log("Pairs, reply directions, selection, time and context passed");
  await b("Воспоминания").click();
  await $(".calendar button:enabled").first().click();
  await $(".memory-thread .bookmark").first().click();
  await $(".bookmark[aria-pressed=true]").first().waitFor();
  await b("Случайный момент").click();
  await b("Открыть весь день").click();
  await b("Словарь чата").click();
  await p.getByLabel("Слово или фраза").fill("термос");
  await b("Найти").click();
  await p.getByRole("heading", { name: "«термос»" }).waitFor();
  await $(".origin").click();
  await $("dialog .highlight").waitFor();
  await close();
  await b("Книга").click();
  await $(".book-controls input.field").first().fill("Поход, лето 2025");
  await b("Следующая страница").click();
  await b("Скачать книгу").click();
  const html = await save(() => b(/Читать в браузере/).click(), /chat-book\.html$/);
  assert.ok(
    html.toString().includes("Поход, лето 2025") &&
      !html.toString().includes("<script") &&
      html.toString().split("<article>").length > 10,
  );
  await b("Скачать книгу").click();
  const pdf = await save(() => b(/Скачать PDF/).click(), /\.pdf$/);
  assert.equal(pdf.slice(0, 5).toString(), "%PDF-");
  assert.ok(pdf.slice(-128).toString().includes("%%EOF"));
  console.log("Memories, phrases, bookmarks and a PDF book passed");
  await b("Итоги").click();
  await $(".recap-settings").waitFor();
  assert.equal(await $(".recap-settings input[type=checkbox]").isChecked(), false);
  const slides = await $(".slide-list button").count();
  assert.ok(slides >= 5);
  await b("Смотреть истории").click();
  await $("dialog .story-frame").waitFor();
  await p.keyboard.press("ArrowRight");
  assert.match(await $("dialog .player-controls span").innerText(), /^2 \//);
  await close();
  await b("Сохранить").click();
  const album = await save(() => b(/Интерактивный альбом/).click(), /\.html$/);
  assert.ok(!album.toString().includes("Планы на выходные"));
  const copy = await ctx.newPage();
  await copy.setContent(album.toString());
  await copy.waitForFunction(() => document.querySelector("img")?.naturalWidth === 1080, null, {
    timeout: 7000,
  });
  await copy.keyboard.press("ArrowRight");
  assert.equal(await copy.locator("#num").innerText(), "2 / " + slides);
  await copy.close();
  await $(".recap-settings input[type=checkbox]").check();
  assert.ok((await $(".slide-list button").count()) > slides);
  await b("Номинации").click();
  await $(".recap-settings summary").click();
  await b("Сохранить").click();
  const png = await save(() => b(/Эта карточка/).click(), /award.*png$/);
  assert.equal(png.readUInt32BE(16), 1080);
  assert.equal(png.readUInt32BE(20), 1920);
  console.log("Stories, interactive HTML and a nomination image passed");
  await b("Игры").click();
  await $(".game-fields select").first().selectOption("2");
  await $(".game-fields select").nth(1).selectOption("3");
  await $(".game-fields select").last().selectOption("0");
  await p.getByPlaceholder("Аня, Миша").fill("Лиза, Марк");
  await p.getByPlaceholder("Слова через запятую").fill("билеты");
  await b("Проверить вопросы").click();
  await $(".review-line").first().waitFor();
  assert.ok(!(await $(".review-list").textContent()).toLowerCase().includes("билеты"));
  assert.equal(await $(".review-line").count(), 6);
  await $(".review-line input").first().uncheck();
  assert.equal(await number(b(/Начать игру/)), 4);
  await b(/Начать игру/).click();
  for (let i = 0; i < 4; i++) {
    await b("Я готов").click();
    if (!i) {
      await b("Пауза").click();
      await b("Продолжить").click();
      await b("Пропустить").click();
    } else await $(".answers button").first().click();
    await $(".answer-result").waitFor();
    await $(".answer-result button").click();
  }
  await $(".scores").waitFor();
  assert.equal(await $(".score-row").count(), 2);
  assert.ok((await $(".scores").innerText()).includes("Марк"));
  console.log("Game host controls, fair turns and results passed");
  await b("Весь архив").click();
  await $(".account-stats").waitFor();
  assert.ok((await number(first())) > primary);
  await $(".account-bars .chart-cursor").press("Home");
  assert.equal(await $(".account-bars .chart-cursor").inputValue(), "0");
  await b("Поиск по чатам").click();
  await b("Фильтры").click();
  await p.getByRole("combobox", { name: "Тип сообщения", exact: true }).selectOption("voice");
  await $(".hit").first().waitFor();
  await p.getByLabel("Начало периода").fill("2026-05-06");
  await p.getByLabel("Конец периода").fill("2025-01-01");
  await p.locator("[role=alert]").filter({ hasText: "дата позже" }).waitFor();
  await b("Сбросить").click();
  await $(".search-intro").waitFor();
  await b("Фильтры").click();
  await p.getByLabel("Вопрос по архиву").fill("Найди ссылку на афишу");
  await b("Найти").click();
  await $(".hit").first().click();
  await $("dialog .highlight").waitFor();
  await close();
  await b("Сравнить чаты").click();
  await $(".room-pair select").nth(1).selectOption("3");
  await $(".duo-list").waitFor();
  await jump("voice", ".voice-line");
  assert.ok((await $(".voice-line").count()) > 0);
  const mini = (id, name) => ({
    name,
    id,
    messages: [{ id: 1, date: "2025-05-04T18:00:01", from_id: "p-" + id, from: name, text: "Уже в пути" }],
  });
  await upload([mini(11, "Первый диалог"), mini(12, "Второй диалог")]);
  await $(".scope").filter({ hasText: "Первый диалог" }).waitFor();
  await b("Весь архив").click();
  await $(".account-stats").waitFor();
  assert.equal(await number(first()), 2);
  await jump("duet", ".empty");
  await jump("network", ".empty");
  await jump("memories", ".calendar");
  assert.equal(await $(".calendar button:enabled").count(), 1);
  await jump("book", ".sheet-controls");
  await jump("recap", ".story-frame");
  await jump("quiz", ".mode-list");
  await b("Проверить вопросы").click();
  await $(".empty").waitFor();
  console.log("Multi-file import, account charts, search, comparison, voice and tiny histories passed");
  await p.setViewportSize({ width: 360, height: 760 });
  await p.reload();
  await $(".compact-mode select").waitFor();
  await $(".compact-mode select").selectOption("author");
  await b("Начать игру").click();
  await $(".answers button").first().click();
  await $(".answer-result").waitFor();
  await b("Выйти").click();
  await p.locator("dialog").getByRole("button", { name: "Закончить", exact: true }).click();
  await $(".compact-mode select").waitFor();
  await b("Меню").click();
  const prefs = await $("dialog .mobile-tools").boundingBox();
  assert.ok(prefs && prefs.y + prefs.height < 200);
  await $("dialog").getByRole("button", { name: "Воспоминания", exact: true }).click();
  await $(".calendar").waitFor();
  assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await p.setViewportSize({ width: 320, height: 568 });
  for (const [page, action] of [
    ["recap", "Сохранить"],
    ["awards", "Сохранить"],
    ["book", "Скачать книгу"],
  ]) {
    await jump(page, ".compact-save");
    const saveButton = b(action);
    const box = await saveButton.boundingBox();
    assert.ok(box && box.y + box.height < 160 && box.height >= 42, "tap target for " + page);
    await saveButton.click();
    await $("dialog .export-options").waitFor();
    await close();
  }
  await jump("overview", ".overview-stats");
  assert.ok(await $(".period span").evaluate((el) => el.scrollWidth <= el.clientWidth + 1));
  await $(".scope").click();
  await $(".chat-picker button[aria-current]").waitFor();
  assert.equal(await $("dialog .drop-zone").count(), 0);
  assert.ok(
    await $(".chat-picker small")
      .first()
      .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
  );
  await close();
  await checkExplorer(ctx, app);
  assert.deepEqual(errors, []);
  assert.deepEqual(outbound, []);
  console.log("No external requests or browser errors");
} catch (e) {
  console.error(
    "on",
    p.url().slice(-90),
    errors.map((s) => s.slice(0, 200)),
  );
  throw e;
} finally {
  await browser.close();
}
