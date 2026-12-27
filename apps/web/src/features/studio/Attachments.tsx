import { useState, useId, useEffect } from "react";
import { Image, FolderOpen, PlayCircle } from "lucide-react";
import { useFormat } from "../../shared/ui";
import { request } from "../library/bridge";
import { desktop } from "../app/hooks/useUrlState";
import type { Moment } from "./shared";
import { useStudio } from "./studioContext";
export function Attach({ compact = false }: { compact?: boolean }) {
  const { L } = useFormat(),
    { attach, attachments, clearMedia, selection } = useStudio();
  const id = useId();
  if (selection.library) return null;
  return (
    <div className="file-pick">
      <input
        hidden
        id={id}
        type="file"
        multiple
        {...{ webkitdirectory: "" }}
        onChange={(e) => {
          if (e.target.files?.length) attach(e.target.files);
          e.target.value = "";
        }}
      />
      <button className="btn" onClick={() => document.getElementById(id)?.click()}>
        <FolderOpen />
        {attachments.size ? L("Другая папка", "Change folder") : L("Папка экспорта", "Export folder")}
      </button>
      {!compact && !attachments.size && (
        <p className="note">
          {L(
            "Чтобы открыть фото и аудио, выберите папку с result.json.",
            "To open photos and audio, select the folder containing result.json.",
          )}
        </p>
      )}
      {!!attachments.size && (
        <button className="go" onClick={clearMedia}>
          {L("Отключить", "Disconnect")}
        </button>
      )}
    </div>
  );
}
export function useMedia(file?: File) {
  const [url, set] = useState<string>();
  useEffect(() => {
    if (!file) {
      set(undefined);
      return;
    }
    const u = URL.createObjectURL(file);
    set(u);
    return () => URL.revokeObjectURL(u);
  }, [file]);
  return url;
}
export function mediaFile(files: Map<string, File>, m: Moment) {
  return m.path ? files.get(m.path) : undefined;
}
export const attachmentId = (m: Moment) => Number(/^library\/([1-9]\d*)$/.exec(m.path || "")?.[1]) || 0;

function LibraryItem({ m }: { m: Moment }) {
  const { L } = useFormat();
  const [src, set] = useState<string>();
  const [loading, pending] = useState(false);
  const [error, fail] = useState(false);
  const photo = m.kind === "photo";
  if (src)
    return photo ? (
      <img className="line-image" src={src} alt={L("Фото из переписки", "Photo from chat")} />
    ) : (
      <audio controls src={src} preload="metadata" />
    );
  return (
    <div className="play-media">
      <button
        className="go"
        disabled={loading}
        onClick={async () => {
          pending(true);
          fail(false);
          try {
            const media = await request({ op: "media", uid: attachmentId(m) });
            set(media.url);
          } catch {
            fail(true);
          } finally {
            pending(false);
          }
        }}
      >
        {photo ? <Image size={15} /> : <PlayCircle size={15} />}
        {loading
          ? L("Открываем…", "Opening…")
          : photo
            ? L("Показать фото", "View photo")
            : L("Открыть запись", "Open recording")}
      </button>
      {error && (
        <p className="error-text" role="alert">
          {L(
            "Файл недоступен. Обновите выгрузку в библиотеке.",
            "Unavailable file. Refresh the library import.",
          )}
        </p>
      )}
    </div>
  );
}
export function LocalMedia({ m }: { m: Moment }) {
  const { attachments, selection } = useStudio();
  const { L } = useFormat();
  const file = mediaFile(attachments, m);
  const url = useMedia(file);
  if (desktop && selection.library && attachmentId(m)) return <LibraryItem key={m.path} m={m} />;
  if (!file || !url) return null;
  return m.kind === "photo" ? (
    <img loading="lazy" className="line-image" src={url} alt={L("Фото из переписки", "Photo from chat")} />
  ) : m.kind === "voice" ? (
    <audio controls preload="none" src={url} />
  ) : null;
}
