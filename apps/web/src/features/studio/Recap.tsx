import { useState, useEffect, useRef, useMemo } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Pause,
  Play,
  Maximize,
  ArrowRight,
  Images,
  FileVideo,
  FileImage,
  FileCode,
  ShieldCheck,
} from "lucide-react";
import { useFormat, Dialog, Empty } from "../../shared/ui";
import { useStudio, useStudy } from "./studioContext";
import { Loading } from "./Transcript";
import { StudioHeading } from "./session";
import {
  drawSlide,
  formatAward,
  prizeNames,
  saveStory,
  saveVideo,
  storyPages,
  videoFormat,
  type Slide,
} from "./story-art";
import { canvasBlob, download } from "./paper";

function Player({
  slides,
  period,
  at,
  setAt,
  full = false,
  expand,
}: {
  slides: Slide[];
  period: string;
  at: number;
  setAt: (i: number) => void;
  full?: boolean;
  expand?: () => void;
}) {
  const { L } = useFormat();
  const [playing, play] = useState(() => full && !matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [elapsed, tick] = useState(0);
  const canvas = useRef<HTMLCanvasElement>(null),
    touch = useRef<number>();
  const active = slides[at];
  const move = (i: number) => {
    play(false);
    setAt(Math.max(0, Math.min(slides.length - 1, i)));
  };
  useEffect(() => {
    let stop = false;
    let start = -1;
    let raf: number;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    tick(0);
    const update = (now: number) => {
      if (!canvas.current || stop || !active) return;
      if (start === -1) start = now;
      const elapsed = Math.max(0, now - start);
      if (elapsed === 0 || (!reduced && elapsed < 650))
        drawSlide(
          canvas.current,
          active,
          at,
          slides.length,
          period,
          reduced ? 1 : Math.min(1, elapsed / 520 + 0.2),
        );
      if (playing) tick(Math.min(100, elapsed / 50));
      if (playing && elapsed >= 5000) {
        if (at === slides.length - 1) play(false);
        else setAt(at + 1);
        return;
      }
      if (playing || (!reduced && elapsed < 600)) raf = requestAnimationFrame(update);
    };
    document.fonts.ready.then(() => {
      if (!stop) raf = requestAnimationFrame(update);
    });
    const pause = () => {
      if (document.hidden) play(false);
    };
    document.addEventListener("visibilitychange", pause);
    return () => {
      stop = true;
      cancelAnimationFrame(raf);
      document.removeEventListener("visibilitychange", pause);
    };
  }, [at, slides, period, playing, active, setAt]);
  useEffect(() => {
    if (!full) return;
    const key = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") move(at - 1);
      if (e.key === "ArrowRight") move(at + 1);
      if (e.code === "Space" && (e.target as HTMLElement)?.tagName !== "BUTTON") {
        e.preventDefault();
        play(!playing);
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  return (
    <div className={"story-player" + (full ? " large-player" : "")}>
      <div className="film-strip">
        {slides.map((_, i) => (
          <i key={i}>
            <i style={{ width: (i < at ? 100 : i === at ? (playing ? elapsed : 100) : 0) + "%" }} />
          </i>
        ))}
      </div>
      <button
        className="story-frame"
        aria-label={active.title + ". " + active.value + ". " + (active.result || "") + " " + active.detail}
        onPointerDown={(e) => {
          touch.current = e.clientX;
        }}
        onPointerUp={(e) => {
          const dx = e.clientX - (touch.current ?? e.clientX);
          if (Math.abs(dx) > 30) move(at + (dx < 0 ? 1 : -1));
        }}
        onClick={(e) => {
          if (touch.current !== undefined && Math.abs(e.clientX - touch.current) > 30) {
            touch.current = undefined;
            return;
          }
          touch.current = undefined;
          const box = e.currentTarget.getBoundingClientRect();
          move(at + (e.clientX && e.clientX - box.left < box.width / 2 ? -1 : 1));
        }}
      >
        <canvas width={900} height={1600} ref={canvas} />
      </button>
      <div className="player-controls">
        <button
          className="icon-button"
          aria-label={L("Назад", "Previous")}
          disabled={!at}
          onClick={() => move(at - 1)}
        >
          <ChevronLeft />
        </button>
        <button
          className="icon-button"
          aria-label={playing ? L("Пауза", "Pause") : L("Смотреть", "Play")}
          onClick={() => {
            if (at === slides.length - 1 && !playing) setAt(0);
            play(!playing);
          }}
        >
          {playing ? <Pause /> : <Play />}
        </button>
        <span aria-live="polite">
          {at + 1} / {slides.length}
        </span>
        <button
          className="icon-button"
          aria-label={L("Дальше", "Next")}
          disabled={at === slides.length - 1}
          onClick={() => move(at + 1)}
        >
          <ChevronRight />
        </button>
        {expand && (
          <button
            className="icon-button"
            aria-label={L("На весь экран", "Full screen")}
            onClick={() => {
              play(false);
              expand();
            }}
          >
            <Maximize />
          </button>
        )}
      </div>
    </div>
  );
}
function ExportStory({
  slides,
  period,
  index,
  close,
  names,
  awards,
}: {
  slides: Slide[];
  period: string;
  index: number;
  close: () => void;
  names: boolean;
  awards: boolean;
}) {
  const { locale, L } = useFormat();
  const [progress, set] = useState<number>(),
    [err, fail] = useState(false);
  const job = useRef<AbortController>();
  useEffect(() => () => job.current?.abort(), []);
  async function save(kind: "html" | "png" | "video" | "zip") {
    job.current = new AbortController();
    set(0);
    fail(false);
    try {
      await document.fonts.ready;
      job.current.signal.throwIfAborted();
      if (kind === "png") {
        const c = document.createElement("canvas");
        c.width = 1080;
        c.height = 1920;
        drawSlide(c, slides[index], index, slides.length, period);
        const blob = await canvasBlob(c);
        job.current.signal.throwIfAborted();
        if (!(await download(blob, "chat-" + (awards ? "award" : "story") + "-" + (index + 1) + ".png")))
          return;
      } else {
        const saved =
          kind === "video"
            ? await saveVideo(slides, period, job.current.signal, set)
            : await saveStory(slides, period, kind, locale === "ru", set, job.current.signal);
        if (!saved) return;
      }
      if (!job.current.signal.aborted) close();
    } catch {
      fail(true);
    } finally {
      set(undefined);
    }
  }
  const mime = videoFormat();
  return (
    <Dialog title={L("Сохранить", "Save")} onClose={close}>
      <p>
        {names
          ? L(
              "На карточках могут быть имена и цитаты. Проверьте их перед отправкой.",
              "Cards may include names and quotes. Review before sharing.",
            )
          : L(
              "На карточках только период и статистика. Названия чата, имён и цитат нет.",
              "Only the period and metrics are visible. Chat title, names and quotes are hidden.",
            )}
      </p>
      {progress === undefined ? (
        <div className="export-options">
          <button onClick={() => save("png")}>
            <FileImage />
            {L("Эта карточка", "This card")}
            <small>PNG</small>
          </button>
          <button onClick={() => save("zip")}>
            <Images />
            {L("Все изображения", "All images")}
            <small>ZIP</small>
          </button>
          <button onClick={() => save("html")}>
            <FileCode />
            {L("Интерактивный альбом", "Interactive album")}
            <small>HTML</small>
          </button>
          {mime && (
            <button onClick={() => save("video")}>
              <FileVideo />
              {L("Вертикальное видео", "Vertical video")}
              <small>{mime.includes("mp4") ? "MP4" : "WebM"}</small>
            </button>
          )}
        </div>
      ) : (
        <>
          <progress className="full-progress" max={1} value={progress} />
          <p role="status">
            {L("Оставьте это окно открытым", "Keep this window visible")} · {Math.floor(progress * 100)}%
          </p>
          <button
            className="btn"
            onClick={() => {
              job.current?.abort();
              close();
            }}
          >
            {L("Отменить", "Cancel")}
          </button>
        </>
      )}
      {err && (
        <p role="alert" className="error-text">
          {L("Экспорт не удался. Попробуйте другой формат.", "Export failed. Try a different format.")}
        </p>
      )}
    </Dialog>
  );
}

export function Recap({ awards }: { awards: boolean }) {
  const fmt = useFormat(),
    { L, range } = fmt;
  const { selection, inspect } = useStudio();
  const [year, choose] = useState(0),
    [personal, show] = useState(false),
    [current, at] = useState(0),
    [popup, setPopup] = useState<"full" | "save">();
  const data = useStudy("recognition", { year });
  const labels = useMemo(() => prizeNames(fmt), [fmt]);
  const slides: Slide[] = useMemo(
    () =>
      !data
        ? []
        : awards
          ? data.awards.map((a) => ({
              visual: "award",
              key: a.key,
              label: labels[a.key][0],
              title: labels[a.key][0],
              anchor: a.id,
              value:
                a.ties.length > 3
                  ? a.name + L(" и ещё ", " and ") + a.ties.length + L("", " others")
                  : [a.name, ...a.ties].join(", "),
              result: formatAward(a.key, a.value, fmt),
              detail: labels[a.key][1],
            }))
          : storyPages(data, fmt, personal),
    [awards, data, personal, L, fmt, labels],
  );
  const page = awards ? "awards" : "recap";
  if (!data)
    return (
      <>
        <StudioHeading page={page} />
        <Loading />
      </>
    );
  const index = Math.min(current, Math.max(0, slides.length - 1)),
    active = slides[index];
  const period =
    (selection.demo ? L("Демо · ", "Demo · ") : "") +
    range(new Date(data.start).toISOString().slice(0, 10), new Date(data.end).toISOString().slice(0, 10));
  return (
    <>
      <StudioHeading page={page}>
        {active && (
          <button
            className="btn compact-save"
            aria-label={L("Сохранить", "Save")}
            onClick={() => setPopup("save")}
          >
            <Download />
            <span>{L("Сохранить", "Save")}</span>
          </button>
        )}
      </StudioHeading>
      <div className="recap-layout">
        {active && (
          <Player slides={slides} period={period} at={index} setAt={at} expand={() => setPopup("full")} />
        )}
        <section className="panel recap-settings">
          <header className="panel-head">
            <h2>{awards ? L("Награды чата", "Chat awards") : L("История чата", "Chat stories")}</h2>
            <select
              value={year}
              onChange={(e) => {
                choose(+e.target.value);
                at(0);
              }}
              className="field"
              aria-label={L("Год", "Year")}
            >
              <option value="0">{L("Всё время", "All time")}</option>
              {data.years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </select>
          </header>
          {!awards ? (
            <label className="check-row">
              <input
                type="checkbox"
                checked={personal}
                onChange={(e) => {
                  show(e.target.checked);
                  at(0);
                }}
              />
              {L("Добавить имена, слова и цитаты", "Include names, words and quotes")}
            </label>
          ) : (
            <details className="explain">
              <summary>{L("За что дают награды", "How awards work")}</summary>
              <p>
                {L(
                  "Учитываем только подтверждённые события. Для скорости нужны три прямых ответа, для длины текста и редких появлений от пяти сообщений. При равенстве делим награду. Если результат одинаков у всех, пропускаем номинацию.",
                  "Speed needs three direct replies. Message length and rare appearances need at least five posts. Tied winners share the card. Identical results across everyone are skipped.",
                )}
              </p>
            </details>
          )}
          {!slides.length ? (
            <Empty>
              {L(
                "Пока нечего сравнивать. Для номинаций нужны разные результаты хотя бы двух авторов.",
                "Awards require different results from at least two authors.",
              )}
            </Empty>
          ) : (
            <>
              <div className="slide-list">
                {slides.map((s, i) => (
                  <button key={i} aria-current={i === index ? "true" : undefined} onClick={() => at(i)}>
                    <span>{s.label}</span>
                    <b>
                      {s.visual === "quote" && s.anchor
                        ? L("Цитата", "Quote")
                        : s.value.split("\n").join(", ")}
                    </b>
                  </button>
                ))}
              </div>
              {active.anchor && (
                <button className="go" onClick={() => inspect(active.anchor!)}>
                  {L("Открыть в переписке", "Open in context")}
                  <ArrowRight size={14} />
                </button>
              )}
              <div className="recap-actions">
                <button className="btn primary" onClick={() => setPopup("full")}>
                  <Play />
                  {L("Смотреть истории", "Play stories")}
                </button>
                <button className="btn" onClick={() => setPopup("save")}>
                  <Download />
                  {L("Сохранить", "Save")}
                </button>
              </div>
              <p className="privacy-note">
                <ShieldCheck />
                {awards || personal
                  ? L("Карточки с личными данными.", "Cards contain personal data.")
                  : L("Без имён и сообщений.", "Names and messages are hidden.")}
              </p>
            </>
          )}
        </section>
        {popup === "full" && (
          <Dialog
            className="story-dialog"
            onClose={() => setPopup(undefined)}
            title={L("Истории", "Stories")}
          >
            <Player full slides={slides} period={period} at={index} setAt={at} />
          </Dialog>
        )}
        {popup === "save" && (
          <ExportStory
            period={period}
            slides={slides}
            index={index}
            close={() => setPopup(undefined)}
            names={awards || personal}
            awards={awards}
          />
        )}
      </div>
    </>
  );
}
