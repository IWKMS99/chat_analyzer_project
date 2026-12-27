import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import { useFormat } from "../../shared/ui";
export function Playback({
  values,
  at,
  onChange,
  label,
}: {
  values: string[];
  at: number;
  onChange: (v: number) => void;
  label: string;
}) {
  const [running, play] = useState(false);
  const { L } = useFormat();
  useEffect(() => {
    if (!running) return;
    if (at >= values.length - 1) {
      play(false);
      return;
    }
    const t = setTimeout(() => onChange(at + 1), 1050);
    return () => clearTimeout(t);
  }, [at, running, values.length, onChange]);
  if (!values.length) return null;
  const move = (n: number) => {
    play(false);
    onChange(n);
  };
  const toggle = () => {
    if (at >= values.length - 1 && !running) onChange(0);
    play(!running);
  };
  return (
    <div className="playback">
      <button
        className="icon-button"
        disabled={values.length < 2}
        aria-label={running ? L("Пауза", "Pause") : L("Воспроизвести", "Play")}
        onClick={toggle}
      >
        {running ? <Pause /> : <Play />}
      </button>
      <button
        className="icon-button"
        disabled={!at}
        aria-label={L("Предыдущий период", "Previous period")}
        onClick={() => move(at - 1)}
      >
        <ChevronLeft />
      </button>
      <input
        type="range"
        min="0"
        max={values.length - 1}
        aria-label={label}
        aria-valuetext={values[at]}
        value={at}
        onChange={(e) => move(+e.target.value)}
      />
      <button
        className="icon-button"
        disabled={at >= values.length - 1}
        aria-label={L("Следующий период", "Next period")}
        onClick={() => move(at + 1)}
      >
        <ChevronRight />
      </button>
      <output>{values[at]}</output>
    </div>
  );
}
