import { useMemo, useId, useEffect, useRef, type ReactNode } from "react";
import { X, ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";
import { useI18n } from "../features/i18n/useI18n";
import type { Kind } from "./message";

export const DAY = 86400000;
export const isoDay = (ms: number) => new Date(ms).toISOString().slice(0, 10);
export const shiftDay = (date: string, by: number) => isoDay(Date.parse(date) + by * DAY);
export const dayCount = (from: string, to: string) =>
  Math.round((Date.parse(to) - Date.parse(from)) / DAY) + 1;
export const pad = (n: number) => String(n).padStart(2, "0");
const plural = { ru: new Intl.PluralRules("ru"), en: new Intl.PluralRules("en") };
export function useFormat() {
  const { ru, L, locale } = useI18n();
  return useMemo(() => {
    const language = ru ? "ru-RU" : "en-GB";
    const num = (n: number) => n.toLocaleString(language);
    const messageCount = (n: number) => {
      const form = plural[locale].select(n);
      const unit = ru
        ? form === "one"
          ? "сообщение"
          : form === "few"
            ? "сообщения"
            : "сообщений"
        : form === "one"
          ? "message"
          : "messages";
      return num(n) + " " + unit;
    };
    const pct = (n: number) =>
      n.toLocaleString(language, { style: "percent", maximumFractionDigits: 1, minimumFractionDigits: 1 });
    const date = (v: string | number, year = false) =>
      new Date(v)
        .toLocaleDateString(language, {
          day: "numeric",
          month: "short",
          year: year ? "numeric" : undefined,
          timeZone: "UTC",
        })
        .replace(" г.", "")
        .replace(".", "");
    const range = (a: string, b: string) =>
      a === b ? date(a, true) : date(a, a.slice(0, 4) !== b.slice(0, 4)) + " – " + date(b, true);
    const duration = (s: number | null) =>
      s === null
        ? "—"
        : s >= 86400
          ? Math.floor(s / 86400) + L(" дн. ", "d ") + Math.floor((s / 3600) % 24) + L(" ч", "h")
          : s >= 3600
            ? Math.floor(s / 3600) + L(" ч ", "h ") + Math.floor((s / 60) % 60) + L(" мин", "m")
            : s >= 60
              ? Math.floor(s / 60) + L(" мин ", "m ") + Math.floor(s % 60) + L(" с", "s")
              : num(s) + L(" с", "s");
    const kinds: Record<Kind, string> = {
      text: L("Текст", "Text"),
      photo: L("Фото", "Photos"),
      voice: L("Голосовые", "Voice notes"),
      video: L("Видео", "Video"),
      sticker: L("Стикеры", "Stickers"),
      file: L("Файлы", "Files"),
      other: L("Другое", "Other"),
    };
    const weekdays = L("Пн Вт Ср Чт Пт Сб Вс", "Mon Tue Wed Thu Fri Sat Sun").split(" ");
    return { num, messageCount, range, pct, duration, date, kinds, weekdays, L, locale };
  }, [ru, L, locale]);
}

export function Dialog({
  title,
  children,
  onClose,
  tools,
  className = "",
}: {
  className?: string;
  title: string;
  tools?: ReactNode;
  children: ReactNode;
  onClose: () => void;
}) {
  const uid = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const pressedOutside = useRef(false);
  const { L } = useI18n();
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      className={"popup " + className}
      ref={dialog}
      aria-labelledby={uid}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onPointerDown={(e) => {
        pressedOutside.current = e.target === dialog.current;
      }}
      onPointerCancel={() => {
        pressedOutside.current = false;
      }}
      onClick={(e) => {
        if (e.target === dialog.current && pressedOutside.current) onClose();
        pressedOutside.current = false;
      }}
    >
      <div className="popup-inner">
        <header>
          <h2 id={uid}>{title}</h2>
          {tools && <div className="mobile-tools">{tools}</div>}
          <button className="icon-button" aria-label={L("Закрыть", "Close")} onClick={onClose}>
            <X />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}

export function Panel({
  title,
  action,
  children,
  className = "",
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={"panel " + className}>
      <header className="panel-head">
        <h2>{title}</h2>
        {action}
      </header>
      {children}
    </section>
  );
}
export function Go({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button className="go" onClick={onClick}>
      {label} <ArrowRight size={15} />
    </button>
  );
}
export function initials(name: string) {
  // Skip punctuation-only segments in names such as "Артём / Дизайн".
  const parts = name.match(/[\p{L}\p{N}][\p{L}\p{M}\p{N}'’-]*/gu);
  if (!parts) return Array.from(name.trim())[0] || "?";
  return parts
    .slice(0, 2)
    .map((s) => Array.from(s.toUpperCase())[0])
    .join("");
}
export function Avatar({ name, index }: { name: string; index: number }) {
  const letters = initials(name);
  return (
    <span className={"avatar hue-" + (index % 7)} aria-hidden>
      {letters}
    </span>
  );
}
export function Empty({ children }: { children: ReactNode }) {
  return <p className="empty">{children}</p>;
}
export function Pager({
  compact,
  offset,
  limit,
  total,
  onChange,
}: {
  compact?: string;
  offset: number;
  limit: number;
  total: number;
  onChange: (n: number) => void;
}) {
  const { L, num } = useFormat();
  if (total <= limit) return null;
  return (
    <div className="pager" role={compact ? "group" : undefined} aria-label={compact}>
      <button
        className={compact ? "icon-button" : "btn"}
        disabled={!offset}
        onClick={() => onChange(Math.max(0, offset - limit))}
        aria-label={compact ? compact + " · " + L("Назад", "Previous") : undefined}
      >
        {compact ? <ChevronLeft size={17} /> : L("Назад", "Previous")}
      </button>
      <span>
        {num(offset + 1)}–{num(Math.min(offset + limit, total))} {L("из", "of")} {num(total)}
      </span>
      <button
        className={compact ? "icon-button" : "btn"}
        disabled={offset + limit >= total}
        onClick={() => onChange(offset + limit)}
        aria-label={compact ? compact + " · " + L("Дальше", "Next") : undefined}
      >
        {compact ? <ChevronRight size={17} /> : L("Дальше", "Next")}
      </button>
    </div>
  );
}
