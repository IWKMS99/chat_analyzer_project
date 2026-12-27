import { ArrowUp, ArrowDown } from "lucide-react";
import { useFormat } from "../../shared/ui";
import { chapters } from "./book-layout";
import { useStudio, type BookDraft } from "./studioContext";
import type { Data } from "./study";
import { mediaFile } from "./Attachments";
import { smallText } from "./shared";
const invert = (items: string[], s: string) =>
  items.includes(s) ? items.filter((i) => i !== s) : [...items, s];

export function BookChapters({
  ordered,
  change,
}: {
  ordered: Data<"book">["sections"];
  change: (patch: Partial<BookDraft>) => void;
}) {
  const { attachments, bookDraft: draft } = useStudio();
  const fmt = useFormat(),
    { L } = fmt;
  const labels = chapters(fmt);
  const swap = (i: number, j: number) => {
    const order = ordered.map((s) => s.key);
    [order[i], order[j]] = [order[j], order[i]];
    change({ order });
  };
  return (
    <>
      <h3>{L("Главы", "Chapters")}</h3>
      {ordered.map((s, i) => {
        if (s.key === "album" && !s.lines.some((m) => mediaFile(attachments, m))) return null;
        return (
          <div className="toc" key={s.key}>
            <input
              type="checkbox"
              aria-label={labels[s.key]}
              checked={!draft.skip.includes(s.key)}
              onChange={() => change({ skip: invert(draft.skip, s.key) })}
            />
            <details>
              <summary>
                {draft.titles[s.key] || labels[s.key]}{" "}
                <span>{s.lines.filter((m) => !draft.omit.includes(m.id)).length}</span>
              </summary>
              <input
                aria-label={L("Название главы", "Chapter title")}
                className="field"
                value={draft.titles[s.key] ?? labels[s.key]}
                maxLength={72}
                onChange={(e) => change({ titles: { ...draft.titles, [s.key]: e.target.value } })}
              />
              {s.key !== "album" && (
                <div className="chapter-moves">
                  <button className="go" disabled={!i} onClick={() => swap(i, i - 1)}>
                    <ArrowUp size={14} />
                    {L("Выше", "Move up")}
                  </button>
                  <button
                    className="go"
                    disabled={i >= ordered.length - 1 || ordered[i + 1]?.key === "album"}
                    onClick={() => swap(i, i + 1)}
                  >
                    <ArrowDown size={14} />
                    {L("Ниже", "Move down")}
                  </button>
                </div>
              )}
              {s.lines.map((m) => (
                <label key={m.id}>
                  <input
                    type="checkbox"
                    checked={!draft.omit.includes(m.id)}
                    onChange={() => change({ omit: invert(draft.omit, m.id) })}
                  />
                  <span>
                    {m.name} · {smallText(m, fmt.kinds)}
                  </span>
                </label>
              ))}
            </details>
          </div>
        );
      })}
    </>
  );
}
