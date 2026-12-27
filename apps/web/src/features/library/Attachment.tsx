import { useRef, useState, useMemo } from "react";
import { Download } from "lucide-react";
import { Dialog, useFormat, Empty } from "../../shared/ui";
import { saveFile } from "../../download";
import type { Hit, Media } from "./bridge";
import { stamp, srt, summarize, includesSpeech } from "./speech";

export function Attachment({
  hit,
  media,
  close,
  speech,
}: {
  hit: Hit;
  media: Media;
  close: () => void;
  speech?: (id: number) => void;
}) {
  const { L, date } = useFormat(),
    player = useRef<HTMLAudioElement>(null);
  const [query, search] = useState("");
  const seek = (time: number) => {
    if (!player.current) return;
    player.current.currentTime = time;
    void player.current.play().catch(() => {});
  };
  const summary = useMemo(() => summarize(media.segments), [media.segments]);
  const lines = media.segments.filter((s) => includesSpeech(s.text, query));
  return (
    <Dialog className="context-popup" title={hit.name + " · " + date(hit.time, true)} onClose={close}>
      {hit.kind === "photo" ? (
        <img className="library-photo" src={media.url} alt={hit.text || L("Фото", "Photo")} />
      ) : (
        <>
          <audio controls ref={player} src={media.url} preload="metadata" />
          {media.segments.length > 0 && (
            <>
              {media.segments.length > 3 && (
                <details className="explain">
                  <summary>{L("Ключевые фрагменты", "Key excerpts")}</summary>
                  {summary.selected.map((i) => (
                    <button className="seek" key={i} onClick={() => seek(media.segments[i].start)}>
                      <time>{stamp(media.segments[i].start)}</time>
                      <span>{media.segments[i].text}</span>
                    </button>
                  ))}
                </details>
              )}
              <div className="actions">
                {summary.topics.map((w) => (
                  <button key={w} className="topic" onClick={() => search(w)}>
                    {w}
                  </button>
                ))}
              </div>
              <input
                className="field"
                type="search"
                aria-label={L("Найти момент", "Find a moment")}
                placeholder={L("Найти момент", "Find a moment")}
                value={query}
                onChange={(e) => search(e.target.value)}
              />
              <div className="transcript-lines">
                {!lines.length && <Empty>{L("Таких слов в записи нет.", "No matching lines.")}</Empty>}
                {lines.map((s, i) => (
                  <button className="seek" key={i} onClick={() => seek(s.start)}>
                    <time>{stamp(s.start)}</time>
                    <span>{s.text}</span>
                  </button>
                ))}
              </div>
              <div className="actions">
                <button
                  className="btn"
                  onClick={() => saveFile("transcript.srt", srt(media.segments), "application/x-subrip")}
                >
                  <Download /> SRT
                </button>
                <button
                  className="btn"
                  onClick={() =>
                    saveFile(
                      "transcript.txt",
                      media.segments.map((s) => s.text).join("\n"),
                      "text/plain;charset=utf-8",
                    )
                  }
                >
                  <Download /> TXT
                </button>
              </div>
            </>
          )}
          {speech && (
            <button className="btn" onClick={() => speech(hit.uid)}>
              {media.segments.length
                ? L("Распознать заново", "Transcribe again")
                : L("Расшифровать", "Transcribe")}
            </button>
          )}
        </>
      )}
    </Dialog>
  );
}
