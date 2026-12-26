import { useMemo, useRef, useState } from "react";
import { ChevronDown, ChevronUp, Download, Search } from "lucide-react";
import { saveCsv } from "../../../download";
import { useI18n } from "../../i18n/useI18n";
import { columnTitle, display, isParticipant, title } from "../lib/formatters";
import type { Dataset, Row } from "../model";
import { Pager } from "./Pager";

const SIZE = 12;
type Sort = { key: string; ascending: boolean };

export function DatasetTable({ dataset, timezone }: { dataset: Dataset; timezone?: string }) {
  const { locale, L } = useI18n();
  const [query, setQuery] = useState("");
  const [order, setOrder] = useState<Sort | null>(null);
  const [page, setPage] = useState(0);
  const scroll = useRef<HTMLDivElement>(null);
  const { columns, rows, id } = dataset;

  const shown = useMemo(() => {
    const filter = query.trim().toLowerCase();
    const subset = filter
      ? rows.filter((row) =>
          columns.some((key) => {
            const value = row[key];
            return (
              String(value ?? "")
                .toLowerCase()
                .includes(filter) ||
              display(value, isParticipant(dataset, key) ? "count" : key, locale, timezone)
                .toLowerCase()
                .includes(filter)
            );
          }),
        )
      : rows;
    if (!order) return subset;
    const collator = new Intl.Collator(locale, { numeric: true, sensitivity: "base" });
    return [...subset].sort((a, b) => {
      const left = a[order.key];
      const right = b[order.key];
      const compared =
        typeof left === "number" && typeof right === "number"
          ? left - right
          : collator.compare(String(left ?? ""), String(right ?? ""));
      return order.ascending ? compared : -compared;
    });
  }, [rows, columns, query, order, locale, timezone, dataset]);
  const current = Math.min(page, Math.max(0, Math.ceil(shown.length / SIZE) - 1));
  const numeric = (key: string) => typeof rows[0][key] === "number";
  const format = (row: Row, key: string) =>
    display(row[key], isParticipant(dataset, key) ? "count" : key, locale, timezone);

  function exportRows() {
    saveCsv(id + ".csv", [columns, ...shown.map((row) => columns.map((key) => row[key]))]);
  }

  return (
    <section className="srv-box">
      <div className="srv-row srv-wrap">
        <h2>
          {L("Строки", "Rows")} · {shown.length.toLocaleString(locale)}
        </h2>
        <div className="srv-row srv-tools">
          <label className="srv-search">
            <Search size={16} />
            <input
              type="search"
              value={query}
              aria-label={L("Поиск по таблице", "Search table")}
              placeholder={L("Поиск по таблице", "Search table")}
              onChange={(event) => {
                setQuery(event.target.value);
                setPage(0);
              }}
            />
          </label>
          <button
            type="button"
            className="srv-btn"
            disabled={!shown.length}
            onClick={exportRows}
            aria-label={L("Скачать все найденные строки в CSV", "Download all matching rows as CSV")}
          >
            <Download size={16} /> CSV
          </button>
        </div>
      </div>
      {shown.length ? (
        <div ref={scroll} className="srv-scroll" tabIndex={0} role="region" aria-label={title(id, locale)}>
          <table>
            <thead>
              <tr>
                {columns.map((key) => (
                  <th
                    key={key}
                    scope="col"
                    data-number={numeric(key)}
                    aria-sort={order?.key !== key ? "none" : order.ascending ? "ascending" : "descending"}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setOrder({ key, ascending: order?.key === key ? !order.ascending : !numeric(key) });
                        setPage(0);
                      }}
                    >
                      {order?.key === key &&
                        (order.ascending ? <ChevronUp size={14} /> : <ChevronDown size={14} />)}
                      {columnTitle(dataset, key, locale)}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shown.slice(current * SIZE, (current + 1) * SIZE).map((row, index) => (
                <tr key={index}>
                  {columns.map((key) => (
                    <td key={key} data-number={numeric(key)}>
                      {format(row, key)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="srv-note" role="status">
          {L("Нет совпадений. Измените запрос.", "No matches. Try a different search.")}
        </p>
      )}
      <Pager
        page={current}
        total={shown.length}
        size={SIZE}
        onChange={(next) => {
          setPage(next);
          if (scroll.current) scroll.current.scrollTop = 0;
        }}
      />
    </section>
  );
}
