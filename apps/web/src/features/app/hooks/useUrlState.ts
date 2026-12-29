import { useState, useEffect } from "react";
import type { Locale } from "../../i18n/model";
export const desktop = import.meta.env.MODE === "desktop";
export const offline = desktop || import.meta.env.MODE === "offline";
export const pages = [
  "overview",
  "activity",
  "conversations",
  "threads",
  "inquiries",
  "links",
  "people",
  "language",
  "messages",
  "compare",
  "duet",
  "network",
  "voice",
  "memories",
  "phrases",
  "book",
  "recap",
  "awards",
  "quiz",
  "account",
  "across",
  "rooms",
  "library",
  "server",
] as const;
export type Page = (typeof pages)[number];

export function preference(key: string, value?: string) {
  try {
    if (value !== undefined) localStorage.setItem("chat-analyzer-" + key, value);
    return localStorage.getItem("chat-analyzer-" + key);
  } catch {
    return null;
  }
}
function read() {
  const params = new URLSearchParams(location.search);
  const lang = params.get("lang") || preference("locale");
  const analysisId = offline ? null : params.get("analysisId")?.trim() || null;
  const hash = location.hash.slice(1) as Page;
  const page: Page = analysisId
    ? "server"
    : pages.includes(hash) && !(offline && hash === "server") && (desktop || hash !== "library")
      ? hash
      : "overview";
  return {
    analysisId,
    page,
    lang: (lang === "en" || lang === "ru"
      ? lang
      : offline || navigator.language.startsWith("ru")
        ? "ru"
        : "en") as Locale,
  };
}
export function useUrlState() {
  const [state, set] = useState(read);
  useEffect(() => {
    function update() {
      set(read());
    }
    window.addEventListener("popstate", update);
    return () => window.removeEventListener("popstate", update);
  }, []);
  function write(next: typeof state, replace: boolean) {
    const url = new URL(location.href);
    if (!offline && location.protocol !== "file:") {
      if (next.analysisId) url.searchParams.set("analysisId", next.analysisId);
      else url.searchParams.delete("analysisId");
      url.searchParams.set("lang", next.lang);
    }
    url.hash = next.page;
    if (url.href !== location.href) {
      try {
        if (replace) history.replaceState(null, "", url);
        else history.pushState(null, "", url);
      } catch {
        /* Some local-file viewers block the History API. */
      }
    }
    set(next);
  }
  return {
    ...state,
    setLang(lang: Locale) {
      preference("locale", lang);
      write({ ...state, lang }, true);
    },
    go(page: Page) {
      write({ ...state, page, analysisId: null }, false);
      window.scrollTo(0, 0);
    },
    setAnalysisId(analysisId: string | null) {
      write({ ...state, page: "server", analysisId }, true);
    },
  };
}
