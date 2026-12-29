import { Subnav } from "../studio/navigation";
import { useState } from "react";
import {
  CalendarDays,
  ChevronDown,
  Download,
  FileJson,
  FileSpreadsheet,
  Printer,
  Users,
  X,
  Check,
} from "lucide-react";
import { saveCsv, saveFile } from "../../download";
import type { Page } from "../app/hooks/useUrlState";
import { type Archive, type Selection } from "./useArchive";
import type { Filters, Report, Info } from "./engine";
import { Dialog, shiftDay, dayCount, pad, useFormat, Avatar, Empty } from "../../shared/ui";
import { Heatmap, Timeline, Rhythm, type Drill } from "./Charts";
import { Content, Leaders, People, Messages, Summary, WordList } from "./Details";
import { ShareCard } from "./ShareCard";
import { ImageDown } from "lucide-react";
import { Compare } from "./Compare";

function Period({
  info,
  filters,
  apply,
  close,
}: {
  info: Info;
  filters: Filters;
  apply: (patch: Filters) => void;
  close: () => void;
}) {
  const { L } = useFormat();
  const [from, start] = useState(filters.from || info.from);
  const [to, end] = useState(filters.to || info.to);
  return (
    <Dialog title={L("Период", "Date range")} onClose={close}>
      <div className="actions">
        {[7, 30, 90]
          .filter((n) => n < dayCount(info.from, info.to))
          .map((n) => (
            <button
              key={n}
              className="btn"
              onClick={() => {
                start(shiftDay(info.to, 1 - n));
                end(info.to);
              }}
            >
              {n} {L("дней", "days")}
            </button>
          ))}
        <button
          className="btn"
          onClick={() => {
            start(info.from);
            end(info.to);
          }}
        >
          {L("Всё время", "All time")}
        </button>
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          apply({ from, to });
        }}
      >
        <div className="date-fields">
          <label>
            {L("Начало", "From")}
            <input
              type="date"
              min={info.from}
              max={info.to}
              required
              value={from}
              onChange={(e) => start(e.target.value)}
            />
          </label>
          <label>
            {L("Конец", "To")}
            <input
              type="date"
              min={from || info.from}
              max={info.to}
              required
              value={to}
              onChange={(e) => end(e.target.value)}
            />
          </label>
        </div>
        <button className="btn primary">{L("Применить", "Apply")}</button>
      </form>
    </Dialog>
  );
}
function Authors({
  info,
  person,
  apply,
  close,
}: {
  info: Info;
  person?: string;
  apply: (patch: Filters) => void;
  close: () => void;
}) {
  const { L } = useFormat();
  const [query, change] = useState("");
  const found = info.people
    .filter((p) => (p.name + " " + p.id).toLowerCase().includes(query.toLowerCase()))
    .slice(0, 200);
  return (
    <Dialog title={L("Автор сообщений", "Message author")} onClose={close}>
      <input
        type="search"
        placeholder={L("Имя или ID", "Name or ID")}
        aria-label={L("Имя или ID", "Name or ID")}
        value={query}
        onChange={(e) => change(e.target.value)}
      />
      <div className="chat-options">
        <button onClick={() => apply({ person: undefined })}>
          <Users />
          {L("Все участники", "Everyone")}
          {!person && <Check />}
        </button>
        {found.map((p, index) => (
          <button key={p.id} onClick={() => apply({ person: p.id })}>
            <Avatar name={p.name} index={index} />
            <span>{p.name}</span>
            {p.name !== p.id && <small>{p.id}</small>}
            {p.id === person && <Check />}
          </button>
        ))}
        {!found.length && <p>{L("Совпадений нет", "No matches")}</p>}
      </div>
      {found.length === 200 && (
        <p className="note">
          {L("Показаны первые 200. Уточните запрос.", "First 200 shown. Narrow your search.")}
        </p>
      )}
    </Dialog>
  );
}
function Export({
  filters,
  report,
  close,
  info,
  demo,
}: {
  filters: Filters;
  report: Report;
  close: () => void;
  info: Info;
  demo: boolean;
}) {
  const { L, range } = useFormat();
  const [card, selectCard] = useState(false);
  if (card)
    return (
      <Dialog title={L("Итоги чата", "Chat summary")} onClose={close}>
        <ShareCard
          report={report}
          period={range(filters.from ?? info.from, filters.to ?? info.to)}
          demo={demo}
        />
      </Dialog>
    );
  const file = "chat-" + (filters.from ?? info.from) + "_" + (filters.to ?? info.to);
  const { starred: _, ...aggregates } = report;
  const keys = ["name", "count", "words", "media", "replies", "medianSec", "starts", "reactions"] as const;
  return (
    <Dialog title={L("Скачать отчёт", "Download report")} onClose={close}>
      <p>
        {L(
          "В CSV участников есть имена. В JSON также попадут ID, слова и поисковые запросы.",
          "Participant CSV includes names. JSON also includes IDs, words and search terms.",
        )}
      </p>
      <div className="chat-options">
        <button onClick={() => selectCard(true)}>
          <ImageDown />
          {L("Итоги без имён и сообщений", "Summary without names or text")}
          <small>PNG</small>
        </button>
        <button
          onClick={() =>
            saveCsv(file + "-daily.csv", [["date", "messages"], ...report.daily.map((d) => [d.day, d.count])])
          }
        >
          <FileSpreadsheet />
          {L("Активные дни", "Active days")}
          <small>CSV</small>
        </button>
        <button
          onClick={() =>
            saveCsv(file + "-people.csv", [[...keys], ...report.people.map((p) => keys.map((k) => p[k]))])
          }
        >
          <FileSpreadsheet />
          {L("Участники", "Participants")}
          <small>CSV</small>
        </button>
        <button
          onClick={() =>
            saveFile(
              file + ".json",
              JSON.stringify(
                {
                  version: 1,
                  filters,
                  from: filters.from || info.from,
                  to: filters.to || info.to,
                  ...aggregates,
                },
                null,
                2,
              ),
              "application/json",
            )
          }
        >
          <FileJson />
          {L("Статистика без переписки", "All metrics without message bodies")}
          <small>JSON</small>
        </button>
        <button
          onClick={() => {
            close();
            requestAnimationFrame(() => window.print());
          }}
        >
          <Printer />
          {L("Печать", "Print current view")}
          <small>PDF</small>
        </button>
      </div>
    </Dialog>
  );
}

interface Props {
  archive: Archive;
  selection: Selection;
  page: Page;
  go: (page: Page) => void;
}

export function Dashboard({ archive, selection, page, go }: Props) {
  const { info } = selection;
  const { report: r, filters: f, setFilters, send } = archive;
  const { range, L, weekdays, kinds } = useFormat();
  const [dialog, show] = useState<"authors" | "export" | "period" | null>(null);
  const close = () => show(null);
  const from = f.from || info.from,
    to = f.to || info.to;
  const apply = (patch: Filters) => {
    close();
    setFilters({ ...f, ...patch });
  };
  const drill: Drill = (patch) => {
    if (patch.word && f.word && patch.word !== f.word)
      patch.withWords = Array.from(new Set([...(f.withWords || []), f.word])).filter((w) => w !== patch.word);
    apply(patch);
    go("messages");
  };
  const author = info.people.find((p) => p.id === f.person);
  const tags = Object.entries({
    kind: f.kind && kinds[f.kind],
    emoji: f.emoji,
    replyTo:
      f.replyTo && L("Кому — ", "To ") + (info.people.find((p) => p.id === f.replyTo)?.name ?? f.replyTo),
    reaction: f.reaction && L("Реакция ", "Reaction ") + f.reaction,
    word: f.word && "«" + f.word + "»",
    ...Object.fromEntries((f.withWords || []).map((s, i) => ["with" + i, "«" + s + "»"])),
    weekday: f.weekday === undefined ? undefined : weekdays[f.weekday],
    hour: f.hour === undefined ? undefined : pad(f.hour) + ":00–" + pad(f.hour) + ":59",
    query: page !== "messages" && f.query && L("Поиск «", "Search “") + f.query + L("»", "”"),
  }).filter(([, label]) => label);
  const filtered = !!(tags.length || author || from !== info.from || to !== info.to);
  const overview = page === "overview";
  const shared = { info, drill };
  return (
    <>
      <div className="heading report-heading section-bar">
        <Subnav page={page} go={go} />
        <p className="only-print">
          {info.chats[info.index].name} · {range(from, to)} {author?.name}
        </p>
        <div className="filter-actions">
          <button className="btn period" onClick={() => show("period")}>
            <CalendarDays />
            <span>{range(from, to)}</span>
            <ChevronDown size={14} />
          </button>
          <button className={"btn author" + (author ? " chosen" : "")} onClick={() => show("authors")}>
            <Users />
            <span>{author?.name || L("Все участники", "Everyone")}</span>
            <ChevronDown size={14} />
          </button>
          <button
            className="btn export"
            disabled={!r?.total}
            aria-label={L("Экспорт отчёта", "Export report")}
            title={L("Экспорт отчёта", "Export report")}
            onClick={() => show("export")}
          >
            <Download />
            <span>{L("Экспорт", "Export")}</span>
          </button>
        </div>
      </div>
      {filtered && (
        <div className="tags">
          {tags.map(([key, value]) => (
            <button
              key={key}
              onClick={() =>
                apply(
                  key.startsWith("with")
                    ? { withWords: f.withWords?.filter((_, i) => "with" + i !== key) }
                    : { [key]: undefined },
                )
              }
            >
              <span>{value}</span>
              <X size={14} />
            </button>
          ))}
          <button className="reset" onClick={() => setFilters({})}>
            {L("Сбросить фильтры", "Reset filters")}
          </button>
        </div>
      )}
      {dialog === "period" && <Period info={info} filters={f} apply={apply} close={close} />}
      {dialog === "authors" && <Authors info={info} person={f.person} apply={apply} close={close} />}
      {dialog === "export" && r && (
        <Export demo={selection.demo} report={r} filters={f} close={close} info={info} />
      )}
      {page === "messages" && <Messages info={info} filters={f} apply={apply} send={send} />}
      {page !== "messages" &&
        (!r ? (
          archive.error ? null : (
            <div className="pending" role="status">
              {L("Считаем…", "Calculating…")}
            </div>
          )
        ) : !r.total ? (
          <Empty>
            {L("По этим фильтрам нет сообщений.", "No messages match your filters.")}{" "}
            <button className="go" onClick={() => setFilters({})}>
              {L("Показать весь чат", "View all")}
            </button>
          </Empty>
        ) : (
          <>
            {overview && (
              <>
                <Summary report={r} />
                <div className="board">
                  <Timeline report={r} from={from} to={to} drill={drill} />
                  <Leaders {...shared} report={r} more={() => go("people")} />
                  <Heatmap report={r} drill={drill} more={() => go("activity")} />
                  <WordList report={r} drill={drill} more={() => go("language")} />
                </div>
              </>
            )}
            {page === "activity" && (
              <div className="board">
                <Heatmap report={r} drill={drill} />
                <Rhythm report={r} drill={drill} />
                <div className="wide">
                  <Timeline report={r} from={from} to={to} drill={drill} />
                </div>
              </div>
            )}
            {page === "people" && <People {...shared} report={r} />}
            {page === "language" && <Content {...shared} report={r} />}
            {page === "compare" && (
              <Compare {...shared} key={from + "/" + to} filters={f} from={from} to={to} send={send} />
            )}
          </>
        ))}
    </>
  );
}
