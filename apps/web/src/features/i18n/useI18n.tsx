import { createContext, useContext, useCallback, useEffect, type PropsWithChildren } from "react";
import type { Locale } from "./model";
interface Settings {
  locale: Locale;
  setLocale: (locale: Locale) => void;
}
const Context = createContext<Settings | null>(null);
export function I18nProvider({ locale, setLocale, children }: PropsWithChildren<Settings>) {
  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);
  return <Context.Provider value={{ locale, setLocale }}>{children}</Context.Provider>;
}
export function useI18n() {
  const ctx = useContext(Context);
  const ru = ctx?.locale === "ru";
  const L = useCallback((russian: string, english: string) => (ru ? russian : english), [ru]);
  if (!ctx) throw Error("Missing language context");
  return { ...ctx, ru, L };
}
