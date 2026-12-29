import { useEffect, useRef, useState, type RefObject } from "react";
import { ArrowLeft, MoveUpRight } from "lucide-react";
import { clock } from "../../../shared/timeline";
import { useFormat, Empty, Pager, isoDay } from "../../../shared/ui";
import { useStudy, useStudio } from "../studioContext";
import { Loading, Transcript, centerLine } from "../Transcript";
import { SaveDiscussion } from "./SaveDiscussion";
import { PAGE } from "./reader";
import type { Entry, Query } from "./talks";

type Props = { item: Entry; q: Query; back: RefObject<HTMLButtonElement>; onBack: () => void };
export function ReadingPane({ item, q, back, onBack }: Props) {
  const { L, date, num, messageCount, range } = useFormat();
  const { inspect } = useStudio();
  const [position, move] = useState<{ focus: string; offset?: number }>({ focus: item.focus });
  const scroll = useRef<HTMLDivElement>(null);
  const episode = q.mode === "conversations",
    question = q.mode === "inquiries";
  const [whole, showWhole] = useState(false);
  const direct = question && item.answers > 0;
  const mode = episode
    ? "session"
    : question && !direct
      ? "context"
      : direct && !whole
        ? "answers"
        : "thread";
  const data = useStudy("readDiscussion", { id: item.id, gap: q.gap, mode, ...position });
  useEffect(() => {
    if (data) centerLine(scroll.current);
  }, [data, position]);

  const jump = (id: string) => {
    if (episode && !data?.rows.some((row) => row.id === id)) inspect(id);
    else move({ focus: id });
  };
  const start = isoDay(item.from),
    end = isoDay(item.to);
  const time = (data?.rows.find((m) => m.id === data.focus) ?? data?.rows[0])?.time;
  const peak = Math.max(...(data?.bins.map((bin) => bin.count) ?? []), 1);
  return (
    <section className="reading-pane" aria-label={L("Переписка", "Conversation")}>
      <div className={"talk-heading" + (question ? " question-heading" : "")}>
        <button
          className="go talk-back"
          aria-label={L("К списку", "Back to list")}
          ref={back}
          onClick={onBack}
        >
          <ArrowLeft size={16} />
          <span>{L("К списку", "Back to list")}</span>
        </button>
        <h2>
          {start === end
            ? date(item.from, true) +
              " · " +
              clock(item.from) +
              (clock(item.from) !== clock(item.to) ? " – " + clock(item.to) : "")
            : range(start, end)}
        </h2>
        {!question && (!episode || item.peak !== item.size) && <span>{messageCount(item.size)}</span>}
        {episode && (
          <button className="go" onClick={() => move({ focus: item.hotId })}>
            {L("Пик в ", "Peak at ") +
              clock(item.hot) +
              " · " +
              num(item.peak) +
              L(" за 10 мин", " in 10 min")}
            <MoveUpRight size={14} />
          </button>
        )}
        {direct && item.size > item.answers + 1 && (
          <button
            className="go"
            onClick={() => {
              showWhole(!whole);
              move({ focus: item.id });
            }}
          >
            {whole
              ? L("Только ответы", "Only replies")
              : L("Вся ветка", "Full thread") + " · " + num(item.size)}
          </button>
        )}
        {(position.focus !== item.id || !!position.offset) && (
          <button className="go" onClick={() => move({ focus: item.id })}>
            {question ? L("К вопросу", "Question") : L("К началу", "Start")}
          </button>
        )}
        {mode !== "context" && (
          <SaveDiscussion
            id={item.id}
            gap={q.gap}
            mode={mode}
            size={mode === "answers" ? item.answers + 1 : item.size}
          />
        )}
      </div>
      {data === undefined ? (
        <Loading />
      ) : !data ? (
        <Empty>{L("Сообщение недоступно", "Message unavailable")}</Empty>
      ) : (
        <>
          {data.bins.length > 1 && (
            <div
              className="talk-bins"
              role="group"
              aria-label={L("Активность по времени", "Activity by time")}
            >
              {data.bins.map((bin, i) => {
                const title =
                  (start === end ? "" : date(bin.time) + " · ") +
                  clock(bin.time) +
                  " · " +
                  messageCount(bin.count);
                const active =
                  time !== undefined &&
                  time >= bin.time &&
                  (!data.bins[i + 1] || time < data.bins[i + 1].time);
                return (
                  <button
                    key={bin.time}
                    disabled={!bin.count}
                    tabIndex={active ? 0 : -1}
                    onKeyDown={(event) => {
                      const enabled = Array.from(
                        event.currentTarget.parentElement!.querySelectorAll<HTMLButtonElement>(
                          "button:enabled",
                        ),
                      );
                      const position = enabled.indexOf(event.currentTarget);
                      const next =
                        event.key === "ArrowLeft"
                          ? position - 1
                          : event.key === "ArrowRight"
                            ? position + 1
                            : event.key === "Home"
                              ? 0
                              : event.key === "End"
                                ? enabled.length - 1
                                : undefined;
                      if (next === undefined) return;
                      event.preventDefault();
                      enabled[next]?.focus();
                    }}
                    title={title}
                    aria-label={title}
                    aria-current={active ? "true" : undefined}
                    onClick={() => move({ focus: bin.id })}
                  >
                    <span style={{ height: Math.max(6, (bin.count / peak) * 100) + "%" }} />
                  </button>
                );
              })}
            </div>
          )}
          <div className="talk-scroll" ref={scroll}>
            <Transcript
              rows={data.rows}
              focus={data.focus}
              query={q.query}
              embedded
              jump={mode === "answers" ? undefined : jump}
              questionTime={mode === "answers" ? item.from : undefined}
              compactDates={isoDay(data.from) === isoDay(data.to)}
            />
          </div>
          <Pager
            compact={L("Сообщения", "Messages")}
            total={data.total}
            limit={PAGE}
            offset={data.offset}
            onChange={(offset) => move({ ...position, offset })}
          />
        </>
      )}
    </section>
  );
}
