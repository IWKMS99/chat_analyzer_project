import { chromium, firefox, webkit } from "playwright-core";

export function launchBrowser() {
  const engine = process.env.TEST_BROWSER || "chromium";
  if (engine === "firefox") return firefox.launch();
  if (engine === "webkit") return webkit.launch();
  if (engine !== "chromium") throw new Error("Unknown TEST_BROWSER");
  return chromium.launch({ channel: process.env.CHROME_CHANNEL || undefined });
}
