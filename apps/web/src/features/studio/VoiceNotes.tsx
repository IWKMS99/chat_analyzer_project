import { useState } from "react";
import { ArrowRight, Search } from "lucide-react";
import { Empty, Panel, Pager, useFormat } from "../../shared/ui";
import { useStudio, useStudy } from "./studioContext";
import { Loading } from "./Transcript";
import { clock } from "../../shared/timeline";
import { Attach, LocalMedia } from "./Attachments";
import { desktop } from "../app/hooks/useUrlState";

export function Voice() {
  const { L, num, duration, date } = useFormat();
  const { selection, inspect, go, attachments } = useStudio();
  const [author, pick] = useState<string>(""),
    [query, search] = useState(""),
    [offset, skip] = useState(0);
  const info = useStudy("voiceNotes", { author, query, offset });
  const [input, change] = useState("");
  return (
    <div className="stack">
      <form
        className="lookup"
        onSubmit={(e) => {
          e.preventDefault();
          search(input.trim());
          skip(0);
        }}
      >
        <label>
          <Search />
          <input
            type="search"
            value={input}
            onChange={(e) => {
              change(e.target.value);
              if (!e.target.value) search("");
            }}
            placeholder={L("Поиск в расшифровках", "Search transcripts")}
            aria-label={L("Поиск в расшифровках", "Search transcripts")}
          />
        </label>
        <select
          className="field"
          aria-label={L("Автор голосовых", "Voice note author")}
          value={author}
          onChange={(e) => {
            pick(e.target.value);
            skip(0);
          }}
        >
          <option value="">{L("Все участники", "Everyone")}</option>
          {selection.info.people.map((p) => (
            <option value={p.id} key={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <button className="btn">{L("Найти", "Search")}</button>
      </form>
      {!info ? (
        <Loading />
      ) : (
        <div className="voice-layout">
          <div className="stack">
            <Panel title={L("Голосовые", "Voice notes")}>
              <div className="mini-stats">
                <div>
                  <span>{L("Записи", "Notes")}</span>
                  <b>{num(info.total)}</b>
                </div>
                <div>
                  <span>{L("Общее время", "Total time")}</span>
                  <b>{info.withLength ? duration(info.totalTime) : "—"}</b>
                </div>
                <div>
                  <span>{L("Расшифровано", "Transcribed")}</span>
                  <b>{num(info.withText)}</b>
                </div>
              </div>
              {info.withLength !== info.total && (
                <p className="note">
                  {L("Длительность указана у ", "Duration known for ")}
                  {num(info.withLength)} {L("из", "of")} {num(info.total)}
                </p>
              )}
              {info.longest && (
                <button className="go" onClick={() => inspect(info.longest!.id)}>
                  {L("Самое длинное", "Longest note")} · {duration(info.longest.seconds!)}{" "}
                  <ArrowRight size={15} />
                </button>
              )}
            </Panel>
            <Panel title={L("Записи и текст", "Audio & transcripts")}>
              <Attach />
              {!!attachments.size && (
                <p className="note">
                  {L(
                    "Доступны записи, для которых в JSON есть путь к файлу.",
                    "Only recordings referenced in JSON are available.",
                  )}
                </p>
              )}
              {desktop ? (
                <button className="go" onClick={() => go("library")}>
                  {L("Расшифровать в библиотеке", "Transcribe in library")}
                  <ArrowRight size={15} />
                </button>
              ) : (
                <p className="note">
                  {L(
                    "В настольном приложении Whisper может расшифровать файлы из папки voice_messages.",
                    "Whisper in the desktop app can transcribe the voice_messages folder.",
                  )}
                </p>
              )}
            </Panel>
            {info.topics.length > 0 && (
              <Panel title={L("Частые слова", "Top spoken words")}>
                {info.topics.map((t) => (
                  <button
                    className="topic"
                    key={t.label}
                    onClick={() => {
                      change(t.label);
                      search(t.label);
                      skip(0);
                    }}
                  >
                    {t.label} · {num(t.count)}
                  </button>
                ))}
              </Panel>
            )}
          </div>
          <Panel title={L("По времени", "Recent first")} action={<small>{num(info.hits)}</small>}>
            {info.rows.map((m) => (
              <article className="voice-line" key={m.id}>
                <button onClick={() => inspect(m.id)}>
                  <b>{m.name}</b>
                  <time>
                    {date(m.time, true)} · {clock(m.time)}
                  </time>
                  <span>{duration(m.seconds ?? null)}</span>
                  <ArrowRight size={14} />
                </button>
                <LocalMedia m={m} />
                <p>{m.transcript || m.text}</p>
              </article>
            ))}
            {!info.rows.length && (
              <Empty>{L("Голосовых по этим условиям нет.", "No matching voice notes.")}</Empty>
            )}
            <Pager total={info.hits} offset={offset} limit={20} onChange={skip} />
          </Panel>
        </div>
      )}
    </div>
  );
}
