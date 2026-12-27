import { useMemo, useCallback, useEffect, useState, useRef } from "react";
import { Play, ArrowRight, Check, X, RotateCcw, Trophy, ShieldCheck, Eye, RefreshCw } from "lucide-react";
import { useFormat, Empty, Panel, Dialog } from "../../shared/ui";
import { modes, type Mode, type QuizOptions, type Riddle } from "./questions";
import { useStudio, useStudy } from "./studioContext";
import { Loading } from "./Transcript";

function useGameNames() {
  const { L, date } = useFormat();
  const names: Record<Mode, string> = {
    author: L("Кто это написал?", "Who wrote it?"),
    finish: L("Продолжи фразу", "Finish the line"),
    date: L("Когда это было?", "When was it?"),
    next: L("Что было дальше?", "What came next?"),
    truth: L("Правда или выдумка?", "Real or altered?"),
    reaction: L("Какая реакция была?", "Which reaction did it get?"),
    style: L("Чей это словарь?", "Whose vocabulary?"),
    origin: L("Кто сказал первым?", "Who said it first?"),
  };
  function answer(r: Riddle, label: string) {
    if (r.mode === "date") return date(label, true);
    if (r.mode === "truth")
      return label === "1" ? L("Так и было", "Real message") : L("Фраза изменена", "Altered line");
    return label;
  }
  return { names, answer };
}
type Score = { name: string; points: number; streak: number; best: number; right: number; played: number };
type Screen = "setup" | "preview" | "quick" | "play";
const mixSeed = () => Math.floor(Math.random() * 2 ** 31);

export function Games() {
  const { selection } = useStudio();
  const { L, num } = useFormat(),
    { names } = useGameNames();
  const [screen, show] = useState<Screen>("setup");
  const [mode, choose] = useState<Mode | "mix">("mix"),
    [rounds, setRounds] = useState(10),
    [seconds, setSeconds] = useState(20);
  const [host, setHost] = useState(""),
    [playerCount, count] = useState(1),
    [muted, hide] = useState<string[]>([]);
  const [exclude, ban] = useState(""),
    [hideLinks, links] = useState(true);
  const [settings, set] = useState<QuizOptions>();
  const [omit, disable] = useState<number[]>([]);
  const [session, start] = useState<{ deck: Riddle[]; players: Score[] }>();
  const result = useStudy(
    "questions",
    settings || { mode: "mix", rounds: 0, exclude: [], hideLinks: true, muted: [], seed: 0 },
    !!settings,
  );
  const players = useMemo(
    () =>
      Array.from(
        { length: playerCount },
        (_, i) =>
          host.split(",")[i]?.trim().slice(0, 24) ||
          (playerCount === 1 ? L("Вы", "You") : L("Игрок ", "Player ") + (i + 1)),
      ),
    [playerCount, host, L],
  );
  const build = (quick = false) => {
    set({
      mode,
      rounds: rounds * playerCount,
      exclude: exclude
        .split(/[,;\n]+/)
        .map((s) => s.trim())
        .filter(Boolean),
      muted,
      hideLinks,
      seed: mixSeed(),
    });
    disable([]);
    show(quick ? "quick" : "preview");
  };
  const filtered = useMemo(() => (result?.deck || []).filter((_, i) => !omit.includes(i)), [result, omit]);
  const usable = Math.floor(filtered.length / players.length) * players.length;
  const begin = useCallback(() => {
    start({
      deck: filtered.slice(0, usable),
      players: players.map((name) => ({ name, points: 0, streak: 0, best: 0, right: 0, played: 0 })),
    });
    show("play");
  }, [filtered, usable, players]);
  useEffect(() => {
    if (screen === "quick" && result) {
      if (usable > 0) begin();
      else show("preview");
    }
  }, [screen, result, usable, begin]);
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" });
  }, [screen, settings?.seed]);
  if (screen === "quick") return <Loading />;
  if (screen === "play" && session)
    return (
      <RoundBoard
        key={settings?.seed}
        {...session}
        seconds={seconds}
        setup={() => show("setup")}
        again={() => build(players.length === 1)}
      />
    );
  if (screen === "preview")
    return !result ? (
      <Loading />
    ) : (
      <div className="game-sheet">
        <Panel
          title={L("Проверьте вопросы", "Review the questions")}
          action={
            <button className="go" onClick={() => show("setup")}>
              {L("Настройки", "Settings")}
            </button>
          }
        >
          <p className="muted">
            {L(
              "Уберите всё, что не хотите показывать. Откройте вопрос, чтобы проверить варианты и правильный ответ.",
              "Deselect private content. Expand a question to review the choices and correct answer.",
            )}
          </p>
          <div className="review-list">
            {result.deck.map((q, i) => (
              <Review
                key={q.id + "/" + i}
                r={q}
                checked={!omit.includes(i)}
                change={() => disable((p) => (p.includes(i) ? p.filter((n) => n !== i) : [...p, i]))}
              />
            ))}
          </div>
          {usable === 0 && (
            <Empty>
              {L(
                "Не хватает подходящих вопросов. Попробуйте смешанный режим или другой чат.",
                "Not enough eligible questions. Try a mixed round or another chat.",
              )}
            </Empty>
          )}
          {usable !== filtered.length && (
            <p className="note">
              {L(
                "Лишние вопросы пропустим, чтобы у всех было поровну.",
                "We skip extra questions so everyone has the same number of turns.",
              )}
            </p>
          )}
          <div className="game-actions">
            <button className="btn primary" disabled={!usable} onClick={begin}>
              <Play />
              {L("Начать игру", "Start game")} · {num(usable)}
            </button>
            <button className="btn" onClick={() => build()}>
              <RefreshCw />
              {L("Другие вопросы", "Shuffle")}
            </button>
          </div>
        </Panel>
      </div>
    );
  return (
    <div className="game-layout">
      <Panel title={L("Во что сыграем?", "Choose a game")} className="mode-section">
        <div className="mode-list">
          {(["mix", ...modes] as const).map((id) => (
            <button key={id} aria-pressed={mode === id} onClick={() => choose(id)}>
              <span>{id === "mix" ? L("Всё вперемешку", "Mixed round") : names[id]}</span>
              {mode === id ? <Check size={17} /> : <span />}
            </button>
          ))}
        </div>
      </Panel>
      <section className="panel game-setup">
        <h2>{L("Партия", "Round setup")}</h2>
        <label className="form-label compact-mode">
          {L("Режим игры", "Game mode")}
          <select className="field" value={mode} onChange={(e) => choose(e.target.value as typeof mode)}>
            {(["mix", ...modes] as const).map((id) => (
              <option key={id} value={id}>
                {id === "mix" ? L("Всё вперемешку", "Mixed round") : names[id]}
              </option>
            ))}
          </select>
        </label>
        <div className="game-fields">
          <label>
            {L("Игроки", "Players")}
            <select className="field" value={playerCount} onChange={(e) => count(+e.target.value)}>
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <option key={n} value={n}>
                  {n === 1 ? L("Один", "Solo") : String(n)}
                </option>
              ))}
            </select>
          </label>
          <label>
            {playerCount === 1 ? L("Вопросы", "Questions") : L("Каждому", "Turns each")}
            <select className="field" value={rounds} onChange={(e) => setRounds(+e.target.value)}>
              {[3, 5, 10, 15].map((n) => (
                <option key={n}>{n}</option>
              ))}
            </select>
          </label>
          <label>
            {L("На ответ", "Time per turn")}
            <select className="field" value={seconds} onChange={(e) => setSeconds(+e.target.value)}>
              {[0, 10, 20, 30, 60].map((n) => (
                <option key={n} value={n}>
                  {n ? n + L(" сек.", " sec") : L("Без лимита", "No limit")}
                </option>
              ))}
            </select>
          </label>
        </div>
        {playerCount > 1 && (
          <label className="form-label">
            {L("Имена через запятую", "Players, separated by commas")}
            <input
              maxLength={180}
              className="field"
              value={host}
              onChange={(e) => setHost(e.target.value)}
              placeholder={L("Аня, Миша", "Ann, Mike")}
            />
            <small>{L("Играйте по очереди на одном устройстве.", "Take turns on the same device.")}</small>
          </label>
        )}
        <label className="form-label">
          {L("Пропустить сообщения со словами", "Skip messages containing")}
          <input
            className="field"
            value={exclude}
            maxLength={512}
            onChange={(e) => ban(e.target.value)}
            placeholder={L("Слова через запятую", "Comma-separated words")}
          />
        </label>
        <label className="check-row">
          <input type="checkbox" checked={hideLinks} onChange={(e) => links(e.target.checked)} />
          {L("Скрыть ссылки, контакты и длинные номера", "Hide links, mentions and long numbers")}
        </label>
        <details className="explain">
          <summary>
            {L("Исключить авторов", "Exclude authors")}
            {muted.length ? " · " + muted.length : ""}
          </summary>
          <div className="muted-people">
            {selection.info.people.map((p) => (
              <label key={p.id} className="check-row">
                <input
                  type="checkbox"
                  checked={muted.includes(p.id)}
                  onChange={(e) =>
                    hide(e.target.checked ? [...muted, p.id] : muted.filter((id) => id !== p.id))
                  }
                />
                {p.name}
              </label>
            ))}
          </div>
        </details>
        <p className="privacy-note">
          <ShieldCheck />
          {playerCount === 1
            ? L(
                "Если кто-то видит ваш экран, сначала проверьте вопросы.",
                "Review the questions first if anyone can see your screen.",
              )
            : L(
                "Сначала вы увидите все вопросы и сможете убрать личные. Не включайте демонстрацию экрана до начала игры.",
                "Review and remove private questions before you start sharing your screen.",
              )}
        </p>
        <div className="game-actions">
          {playerCount === 1 && (
            <button className="btn primary" onClick={() => build(true)}>
              <Play />
              {L("Начать игру", "Start game")}
            </button>
          )}
          <button className={playerCount === 1 ? "btn" : "btn primary"} onClick={() => build()}>
            <Eye />
            {L("Проверить вопросы", "Review questions")}
          </button>
        </div>
      </section>
    </div>
  );
}

function Review({ r, checked, change }: { r: Riddle; checked: boolean; change: () => void }) {
  const { names, answer } = useGameNames();
  const { L, date } = useFormat();
  return (
    <div className="review-line">
      <input
        type="checkbox"
        aria-label={L("Включить вопрос", "Include question") + " " + r.text.slice(0, 40)}
        checked={checked}
        onChange={change}
      />
      <details>
        <summary>
          <b>{names[r.mode]}</b>
          <span>{r.text}</span>
        </summary>
        <ol>
          {r.answers.map((choice, i) => (
            <li key={i}>
              {answer(r, choice)} {i === r.correct && <Check size={15} />}
            </li>
          ))}
        </ol>
        <p>
          {r.by} · {date(r.time, true)} {r.note} {r.real || ""}
        </p>
      </details>
    </div>
  );
}
function RoundBoard({
  deck,
  players,
  seconds,
  setup,
  again,
}: {
  deck: Riddle[];
  players: Score[];
  seconds: number;
  setup: () => void;
  again: () => void;
}) {
  const [i, next] = useState(0),
    [scores, score] = useState(players);
  const [chosen, choose] = useState<number>();
  const [time, setTime] = useState(seconds),
    [paused, pause] = useState(false),
    [exit, confirm] = useState(false);
  const [ready, turn] = useState(players.length === 1);
  const { L, date, num } = useFormat(),
    { names, answer } = useGameNames();
  const user = i % players.length,
    player = scores[user],
    r = deck[i];
  const settled = useRef(false);
  const guess = useCallback(
    (n: number) => {
      if (settled.current || !r || !ready || paused || exit) return;
      settled.current = true;
      const win = n === r.correct;
      choose(n);
      score((list) =>
        list.map((p, j) => {
          if (j !== user) return p;
          const streak = win ? p.streak + 1 : 0;
          return {
            ...p,
            played: p.played + 1,
            right: p.right + (win ? 1 : 0),
            streak,
            best: Math.max(p.best, streak),
            points: p.points + (win ? 100 + Math.min(50, (streak - 1) * 10) : 0),
          };
        }),
      );
    },
    [r, ready, paused, exit, user],
  );
  useEffect(() => {
    if (!r || !seconds || !ready || paused || exit || chosen !== undefined) return;
    if (time <= 0) {
      guess(-1);
      return;
    }
    const t = setTimeout(() => setTime((n) => n - 1), 1000);
    return () => clearTimeout(t);
  }, [time, paused, exit, r, ready, chosen, seconds, guess]);
  useEffect(() => {
    const hide = () => {
      if (document.hidden && r && chosen === undefined) pause(true);
    };
    document.addEventListener("visibilitychange", hide);
    return () => document.removeEventListener("visibilitychange", hide);
  }, [r, chosen]);
  const resultRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (chosen !== undefined) resultRef.current?.scrollIntoView({ block: "nearest" });
    else window.scrollTo({ top: 0, behavior: "instant" });
  }, [i, chosen]);
  function advance() {
    settled.current = false;
    choose(undefined);
    setTime(seconds);
    next(i + 1);
    turn(players.length === 1);
  }
  if (!r)
    return (
      <section className="panel game-sheet scores">
        <Trophy size={36} />
        <h2>{L("Итоги игры", "Results")}</h2>
        {[...scores]
          .sort((a, b) => b.points - a.points)
          .map((p, k) => (
            <div className="score-row" key={k}>
              <div>
                <b>{p.name}</b>
                <p>
                  {p.right} / {p.played} · {L("Лучшая серия", "Best streak")} {p.best}
                </p>
              </div>
              <strong>{num(p.points)}</strong>
            </div>
          ))}
        <div className="game-actions">
          <button className="btn primary" onClick={again}>
            <RotateCcw />
            {L("Ещё партия", "Play again")}
          </button>
          <button className="btn" onClick={setup}>
            {L("К выбору игры", "Back to games")}
          </button>
        </div>
      </section>
    );
  return (
    <section className="panel game-sheet round">
      <header>
        <strong>
          {player.name} · {num(player.points)}
        </strong>
        <span>
          {i + 1} / {deck.length}
        </span>
        <button className="go" onClick={() => confirm(true)}>
          {L("Выйти", "End")}
        </button>
      </header>
      {!ready || paused ? (
        <div className="turn-curtain">
          <h2>{paused ? L("Пауза", "Paused") : player.name}</h2>
          <p>{!paused ? L("Передайте ход этому игроку.", "Pass the device to this player.") : null}</p>
          <button
            className="btn primary"
            onClick={() => {
              turn(true);
              pause(false);
            }}
          >
            <Play />
            {!paused ? L("Я готов", "Ready") : L("Продолжить", "Resume")}
          </button>
        </div>
      ) : (
        <>
          {!!seconds && (
            <progress
              aria-label={L("Время на ответ", "Time left")}
              className="full-progress"
              value={time}
              max={seconds}
            />
          )}
          <div className="prompt">
            <h2>{names[r.mode]}</h2>
            <blockquote dir="auto">{r.text}</blockquote>
          </div>
          <div className={"answers" + (r.mode === "next" ? " vertical" : "")}>
            {r.answers.map((v, j) => (
              <button
                key={j}
                className={
                  chosen === undefined ? "" : r.correct === j ? "right" : j === chosen ? "wrong" : ""
                }
                disabled={chosen !== undefined}
                onClick={() => guess(j)}
              >
                {answer(r, v)}
                {chosen !== undefined && (r.correct === j ? <Check /> : j === chosen ? <X /> : null)}
              </button>
            ))}
          </div>
          {chosen !== undefined ? (
            <div className="answer-result" ref={resultRef} role="status">
              <div>
                <strong>
                  {chosen === r.correct
                    ? L("Верно", "Correct")
                    : chosen === -2
                      ? L("Вопрос пропущен", "Skipped")
                      : chosen === -1
                        ? L("Время вышло", "Time is up")
                        : L("Не угадали", "Not quite")}
                  {player.streak > 1 ? " · " + L("Серия ", "Streak ") + player.streak : ""}
                </strong>
                {r.mode !== "style" && (
                  <p>
                    {r.by} · {date(r.time, true)} {r.note && "→ " + r.note}
                  </p>
                )}
                {r.real && <p>{r.real}</p>}
              </div>
              <button className="btn primary" onClick={advance}>
                {i + 1 === deck.length ? L("Результаты", "Results") : L("Дальше", "Next")}
                <ArrowRight />
              </button>
            </div>
          ) : (
            <div className="game-actions">
              <button className="go" onClick={() => pause(true)}>
                {L("Пауза", "Pause")}
              </button>
              {!!seconds && (
                <b>
                  {time} {L("с", "s")}
                </b>
              )}
              <button className="go" onClick={() => guess(-2)}>
                {L("Пропустить", "Skip")}
              </button>
            </div>
          )}
        </>
      )}
      {exit && (
        <Dialog title={L("Закончить игру?", "End the game?")} onClose={() => confirm(false)}>
          <p>{L("Текущий счёт не сохранится.", "The score will be lost.")}</p>
          <button className="btn" onClick={setup}>
            {L("Закончить", "End game")}
          </button>
          <button className="btn primary" onClick={() => confirm(false)}>
            {L("Продолжить", "Keep playing")}
          </button>
        </Dialog>
      )}
    </section>
  );
}
