import { strict as assert } from "node:assert";
import { readFile } from "node:fs/promises";

// Exercise the offline file, real worker and user-facing paths. Use a fresh
// tab so bookmarks and search filters never leak into the studio scenarios.
export async function checkExplorer(context, app) {
  const p = await context.newPage();
  p.setDefaultTimeout(10000);
  const $ = (s) => p.locator(s);
  const key = (name) => p.getByRole("button", { name, exact: typeof name === "string" });
  const select = (name, value) => p.getByRole("combobox", { name, exact: true }).selectOption(value);
  const jump = async (id) =>
    p.evaluate((hash) => {
      location.hash = hash;
      scrollTo(0, 0);
    }, id);
  const focused = () => $(".talk-scroll .highlight");
  const close = async () => {
    await p.keyboard.press("Escape");
    await p.locator("dialog[open]").waitFor({ state: "hidden" });
  };
  try {
    await p.goto(app);
    await $(".stats dd").first().waitFor();
    await key("Разговоры").click();
    await focused().filter({ hasText: "к маяку" }).waitFor();
    assert.equal(await $(".talk-scroll article").count(), 20);
    await key("Сохранить разговор").click();
    assert.equal(await $("dialog input[type=checkbox]").isChecked(), false);
    const [download] = await Promise.all([
      p.waitForEvent("download"),
      $("dialog .chat-options button").first().click(),
    ]);
    assert.equal(download.suggestedFilename(), "chat-session.txt");
    const text = await readFile(await download.path(), "utf8");
    assert.match(text, /к маяку/);
    assert.match(text, /электричку кто-нибудь/);
    assert.doesNotMatch(text, /Смирнова|Морозова/);
    await $(".talk-bins button:enabled").last().click();
    await focused().filter({ hasText: "электричку" }).waitFor();
    await key(/Пик в/).click();
    await focused().filter({ hasText: "к маяку" }).waitFor();
    await $(".talk-scroll .reply-quote").first().click();
    await focused().locator(".bookmark").click();
    await focused().locator(".bookmark[aria-pressed=true]").waitFor();
    await $(".talk-scroll .line-actions button:first-child").first().click();
    await $("dialog.context-popup .highlight").waitFor();
    await key(/^Ветка ответов/).click();
    await key("Вся переписка").waitFor();
    assert.ok((await $("dialog .transcript article").count()) < 20);
    await close();
    await p.keyboard.press("/");
    await p.waitForFunction(() => document.activeElement?.id === "discussion-search");
    await $("#discussion-search").fill("электричку кто");
    await focused().locator("mark").waitFor();
    await key("Фильтры").click();
    await p.getByLabel("Автор", { exact: true }).fill("Несуществующий автор");
    await $(".explorer .empty").waitFor();
    await p.getByLabel("Автор", { exact: true }).fill("Лера");
    await focused().filter({ hasText: "электричку" }).waitFor();
    await key("Ветки ответов").click();
    await $(".talk-scroll .reply-quote").first().waitFor();
    await $("#discussion-search").fill("его открыли");
    await focused().locator("mark").waitFor();
    await focused().locator(".reply-quote").click();
    await focused().filter({ hasText: "мост" }).waitFor();
    await key("Вопросы").click();
    await select("Прямые ответы", "open");
    await $(".talk-item").first().filter({ hasText: "Без прямого ответа" }).waitFor();
    await select("Прямые ответы", "answered");
    await $("#discussion-search").fill("второй термос");
    await focused().locator("mark").waitFor();
    await $(".talk-scroll article").filter({ hasText: "чай и кружки" }).waitFor();
    assert.equal(await $(".talk-scroll article").count(), 2);
    await key(/Вся ветка/).click();
    await $(".talk-scroll .reply-quote").first().waitFor();
    assert.ok((await $(".talk-scroll article").count()) > 2);
    await key("Только ответы").click();
    await focused().locator("mark").waitFor();
    await key("Сообщения").click();
    await $(".results article").first().waitFor();
    await key("Из книги").click();
    await p.waitForFunction(() => document.querySelectorAll(".results article").length === 1);
    assert.match(await $(".results").innerText(), /к маяку/);
    await key("Из книги").click();
    await select("Порядок сообщений", "answers");
    await $(".results footer .go").first().click();
    await key("Вся переписка").waitFor();
    await close();
    await select("Порядок сообщений", "reactions");
    await $(".results footer").first().waitFor();
    await key("Ссылки").click();
    await $(".link-title").filter({ hasText: "example.org/trail" }).click();
    await $(".link-matches button:not(.bookmark)").first().waitFor();
    assert.equal(await $(".link-matches .bookmark").count(), 2);
    await $(".link-matches button:not(.bookmark)").nth(1).click();
    await $("dialog .highlight").filter({ hasText: "Держи" }).waitFor();
    await close();
    await select("Сайт", "cafe.example.org");
    await $(".link-title").filter({ hasText: "/menu" }).waitFor();
    await p.waitForFunction(() => document.querySelectorAll(".link-title").length === 1);
    await key("Слова").click();
    await $(".symbols").last().locator("button").first().click();
    await $(".tags").filter({ hasText: "Реакция" }).waitFor();
    await $(".results article").first().waitFor();
    await key("Сбросить фильтры").click();
    await key("Участники").click();
    const pair = $(".pairs button").first();
    const count = Number((await pair.locator("b").innerText()).replace(/\D/g, ""));
    await pair.click();
    await $(".results article").first().waitFor();
    assert.equal(Number((await $(".panel-head h2").innerText()).replace(/\D/g, "")), count);
    await key("Сбросить фильтры").click();
    await key("Обзор").click();
    await key("Сравнение").click();
    await $(".changes button").first().waitFor();
    await select("Длина периодов", "7");
    await select("Что сравнить", "authors");
    await $(".changes-unit").filter({ hasText: "Сообщений в день" }).waitFor();
    await $(".changes button").first().click();
    await $(".results article").first().waitFor();
    await p.setViewportSize({ width: 390, height: 844 });
    await jump("inquiries");
    const first = $(".talk-item").first();
    await first.waitFor();
    for (const box of await $(".explorer-tools select").all())
      assert.ok((await box.boundingBox()).width > 125);
    await first.click();
    await focused().waitFor();
    assert.ok(!(await first.isVisible()));
    await key("К списку").click();
    await first.waitFor();
    await first.click();
    await p.keyboard.press("Escape");
    await first.waitFor();
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    console.log(
      "Discussion timeline, quotes, questions, saved posts, links, rankings, comparison and mobile return passed",
    );
  } finally {
    await p.close();
  }
}
