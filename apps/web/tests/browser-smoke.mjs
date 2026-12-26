import { strict as assert } from "node:assert";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

// A production file:// smoke test. No dev server, mocks or network.
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || undefined });
try {
  const page = await browser.newPage({
    offline: true,
    locale: "ru-RU",
    viewport: { width: 1440, height: 930 },
  });
  page.setDefaultTimeout(10000);
  const errors = [],
    requests = [];
  page.on("pageerror", (err) => errors.push(err.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  page.on("request", (r) => {
    if (/^https?:/.test(r.url())) requests.push(r.url());
  });
  const button = (name) => page.getByRole("button", { name, exact: true });
  const count = async () => Number((await page.locator(".stats dd").first().innerText()).replace(/\D/g, ""));
  const upload = async (file) => {
    await button("Открыть чат").click();
    await page.locator("dialog input[type=file]").setInputFiles(file);
  };
  await page.goto(new URL("../dist-offline/index.html", import.meta.url).href);
  const demoCount = await count();
  assert(demoCount > 0);
  assert.equal(await page.locator(".cell").count(), 7 * 24);
  assert.equal(await button("Серверные отчёты").count(), 0);
  await page.locator(".inspect-graph").focus();
  await page.keyboard.press("Enter");
  await page.locator(".results").waitFor();
  await button("Сбросить фильтры").click();
  await upload(fileURLToPath(new URL("../../../examples/example_chat.json", import.meta.url)));
  await page.getByText("Synthetic Demo Chat", { exact: true }).waitFor();
  assert.equal(await count(), 4);
  await upload({ name: "broken.json", mimeType: "application/json", buffer: Buffer.from("{") });
  await page.getByRole("alert").waitFor();
  assert.equal(await count(), 4);
  await button("Закрыть").click();
  await button("Экспорт отчёта").click();
  await page.getByRole("button", { name: /Итоги без/ }).click();
  const event = page.waitForEvent("download");
  await button("Скачать PNG").click();
  assert.equal((await event).suggestedFilename(), "chat-summary.png");
  await page.keyboard.press("Escape");
  await page.reload();
  await page.locator(".scope small").waitFor();
  assert.equal(await count(), demoCount);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator(".heat [data-empty=false]").first().click();
  await page.locator(".pick-hour button:enabled").first().click();
  await page.locator(".results").waitFor();
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.deepEqual(requests, []);
  assert.deepEqual(errors, []);
  console.log("Portable HTML: import, recovery, drill-down, PNG, reload, mobile and offline checks passed.");
} finally {
  await browser.close();
}
