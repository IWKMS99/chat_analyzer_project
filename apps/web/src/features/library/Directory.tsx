import { useMemo, useState } from "react";
import { ChartColumn, ArrowUpRight, Trash2 } from "lucide-react";
import type { Stored } from "./bridge";
import { Panel, Pager, Empty, useFormat, isoDay } from "../../shared/ui";

type Props = {
  chats: Stored[];
  picked: number[];
  mark: (next: number[]) => void;
  open: (items: Stored[]) => void;
  inspect: (items: Stored[]) => void;
  remove: (item: Stored) => void;
};
const pageSize = 12;
export function Directory({ chats, picked, mark, open, inspect, remove }: Props) {
  const { L, num, range, locale } = useFormat();
  const [query, type] = useState(""),
    [order, sort] = useState("recent"),
    [offset, page] = useState(0);
  const find = chats.length > 6;
  const filtered = useMemo(() => {
    const key = find ? query.trim().toLowerCase().replace(/ё/g, "е") : "";
    const list = chats.filter((c) => !key || c.name.toLowerCase().replace(/ё/g, "е").includes(key));
    if (order === "name") list.sort((a, b) => a.name.localeCompare(b.name, locale));
    if (order === "count") list.sort((a, b) => b.count - a.count);
    return list;
  }, [order, chats, query, locale, find]);
  const checked = new Set(picked);
  const selected = chats.filter((c) => checked.has(c.id));
  const scope = selected.length ? selected : filtered;
  const start = Math.min(offset, Math.max(0, Math.floor((filtered.length - 1) / pageSize) * pageSize));
  return (
    <Panel
      title={L("Сохранённые чаты", "Saved chats") + " · " + num(chats.length)}
      action={
        <div className="actions">
          {selected.length > 0 && (
            <button className="go" onClick={() => mark([])}>
              {L("Снять выбор", "Clear selection")}
            </button>
          )}
          <button className="btn" disabled={!scope.length} onClick={() => inspect(scope)}>
            <ChartColumn />
            {L("Сводка", "Summary")}
            {scope.length !== chats.length ? " · " + num(scope.length) : ""}
          </button>
          {selected.length > 0 && (
            <button className="btn primary" onClick={() => open(selected)}>
              {L("Открыть вместе", "Open together")} · {num(selected.length)}
            </button>
          )}
        </div>
      }
    >
      {find && (
        <div className="directory-tools">
          <input
            type="search"
            value={query}
            className="field"
            aria-label={L("Найти сохранённый чат", "Find a saved chat")}
            placeholder={L("Название чата", "Chat name")}
            onChange={(e) => {
              type(e.target.value);
              page(0);
            }}
          />
          <select
            className="field"
            value={order}
            aria-label={L("Порядок чатов", "Order chats")}
            onChange={(e) => {
              sort(e.target.value);
              page(0);
            }}
          >
            <option value="recent">{L("По дате", "Recent first")}</option>
            <option value="count">{L("По числу сообщений", "Most messages")}</option>
            <option value="name">{L("По названию", "By name")}</option>
          </select>
          {filtered.length > 0 && (
            <button
              className="go"
              onClick={() => mark([...new Set([...picked, ...filtered.map((c) => c.id)])])}
            >
              {query.trim() ? L("Выбрать найденные", "Select matches") : L("Выбрать все", "Select all")} ·{" "}
              {num(filtered.length)}
            </button>
          )}
        </div>
      )}
      <div className="stored-list">
        {filtered.slice(start, start + pageSize).map((c) => (
          <div key={c.id}>
            <input
              type="checkbox"
              aria-label={L("Выбрать ", "Select ") + c.name}
              checked={checked.has(c.id)}
              onChange={(e) =>
                mark(e.target.checked ? [...picked, c.id] : picked.filter((id) => id !== c.id))
              }
            />
            <button
              className="stored-label"
              onClick={() => inspect([c])}
              title={L("Сводка и выбор дат", "Summary and dates")}
            >
              <strong dir="auto">{c.name}</strong>
              <small>{range(isoDay(c.first), isoDay(c.last))}</small>
            </button>
            <span>{num(c.count)}</span>
            <button className="btn" onClick={() => open([c])}>
              {L("Открыть", "Open")}
              <ArrowUpRight />
            </button>
            <button
              className="icon-button"
              aria-label={L("Удалить ", "Remove ") + c.name}
              onClick={() => remove(c)}
            >
              <Trash2 />
            </button>
          </div>
        ))}
      </div>
      {!filtered.length && (
        <Empty>{L("Таких чатов нет. Проверьте название.", "No matching chats. Check the name.")}</Empty>
      )}
      <Pager
        total={filtered.length}
        offset={start}
        limit={pageSize}
        onChange={(n) => {
          page(n);
          window.scrollTo(0, 0);
        }}
      />
      <p className="note">
        {L(
          "Нажмите на название, чтобы выбрать даты. При повторном импорте чата с тем же Telegram ID сообщения обновятся. Вложения останутся в папке выгрузки.",
          "Choose a name to select dates. Importing the same Telegram chat ID updates its messages. Attachments stay in the export folder.",
        )}
      </p>
    </Panel>
  );
}
