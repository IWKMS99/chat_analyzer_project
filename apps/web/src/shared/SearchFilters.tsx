import { SlidersHorizontal } from "lucide-react";
import { useFormat } from "./ui";
import type { Kind } from "./message";

export type SearchOptions = { author: string; kind: Kind | ""; from: string; to: string };
export const emptySearch: SearchOptions = { author: "", kind: "", from: "", to: "" };
export const invalidRange = ({ from, to }: SearchOptions) => !!(from && to && to < from);
export const filterCount = (v: SearchOptions) => Object.values(v).filter((x) => x.trim()).length;
export function FilterToggle({
  expanded,
  toggle,
  value,
}: {
  expanded: boolean;
  toggle: (v: boolean) => void;
  value: SearchOptions;
}) {
  const { L } = useFormat();
  const active = filterCount(value);
  return (
    <button
      className="go"
      type="button"
      aria-expanded={expanded}
      aria-controls="query-filters"
      onClick={() => toggle(!expanded)}
    >
      <SlidersHorizontal size={16} />
      {L("Фильтры", "Filters")}
      {active ? " · " + active : ""}
    </button>
  );
}
export function SearchFilters({
  expanded,
  value,
  change,
  form,
  media = false,
}: {
  expanded: boolean;
  value: SearchOptions;
  change: (next: SearchOptions) => void;
  form: string;
  media?: boolean;
}) {
  const { L, kinds } = useFormat();
  const invalid = invalidRange(value);
  return (
    <>
      <div className={"query-filters" + (media ? " for-media" : "")} id="query-filters" hidden={!expanded}>
        <label>
          {L("Автор", "Author")}
          <input
            className="field"
            type="search"
            form={form}
            value={value.author}
            placeholder={L("Имя или ID", "Name or ID")}
            onChange={(e) => change({ ...value, author: e.target.value })}
            maxLength={128}
          />
        </label>
        {!media && (
          <label>
            {L("Тип сообщения", "Type")}
            <select
              className="field"
              aria-label={L("Тип сообщения", "Type")}
              value={value.kind}
              onChange={(e) => change({ ...value, kind: e.target.value as SearchOptions["kind"] })}
            >
              <option value="">{L("Все типы", "All types")}</option>
              {Object.entries(kinds).map(([id, title]) => (
                <option key={id} value={id}>
                  {title}
                </option>
              ))}
            </select>
          </label>
        )}
        <label>
          {L("Начало периода", "From")}
          <input
            className="field"
            type="date"
            form={form}
            aria-invalid={invalid}
            value={value.from}
            onChange={(e) => change({ ...value, from: e.target.value })}
          />
        </label>
        <label>
          {L("Конец периода", "To")}
          <input
            className="field"
            type="date"
            form={form}
            aria-invalid={invalid}
            value={value.to}
            onChange={(e) => change({ ...value, to: e.target.value })}
          />
        </label>
      </div>
      {invalid && (
        <p className="error-text" role="alert">
          {L(
            "Начальная дата позже конечной. Поменяйте даты местами.",
            "The start date is later than the end date. Swap the dates.",
          )}
        </p>
      )}
    </>
  );
}
