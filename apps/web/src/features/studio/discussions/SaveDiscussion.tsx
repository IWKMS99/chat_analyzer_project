import { useEffect, useRef, useState } from "react";
import { Download, FileSpreadsheet, FileText } from "lucide-react";
import { download } from "../../../download";
import { Dialog, useFormat } from "../../../shared/ui";
import { useStudio } from "../studioContext";
import type { ExportScope, FileType } from "./export";

export function SaveDiscussion({ size, ...scope }: ExportScope & { size: number }) {
  const { L, messageCount, locale, kinds } = useFormat();
  const { archive } = useStudio();
  const [opened, open] = useState(false);
  const [names, include] = useState(false);
  const [busy, wait] = useState(false);
  const pending = useRef<(() => void) | undefined>();
  useEffect(() => () => pending.current?.(), []);
  const title =
    scope.mode === "answers"
      ? L("Сохранить вопрос и ответы", "Save question and replies")
      : scope.mode === "thread"
        ? L("Сохранить ветку", "Save thread")
        : L("Сохранить разговор", "Save discussion");
  function close() {
    pending.current?.();
    wait(false);
    open(false);
    include(false);
  }
  function save(format: FileType) {
    wait(true);
    pending.current = archive.send(
      { type: "study", request: { op: "writeDiscussion", args: { ...scope, format, names, locale, kinds } } },
      async (response) => {
        if (response.type === "study" && response.result instanceof Blob) {
          const saved = await download(response.result, "chat-" + scope.mode + "." + format);
          if (saved) close();
        }
        wait(false);
      },
    );
  }
  return (
    <>
      <button
        className="icon-button save-discussion"
        title={title}
        aria-label={title}
        onClick={() => open(true)}
      >
        <Download size={17} />
      </button>
      {opened && (
        <Dialog title={title} onClose={close}>
          <b>{messageCount(size)}</b>
          <label className="check-row">
            <input
              type="checkbox"
              checked={names}
              disabled={busy}
              onChange={(e) => include(e.target.checked)}
            />
            {L("Добавить имена авторов", "Include author names")}
          </label>
          <p className="note">
            {L(
              "В тексте и расшифровках могут быть личные данные.",
              "Original messages and transcripts may contain personal information.",
            )}
          </p>
          <div className="chat-options">
            <button disabled={busy} onClick={() => save("txt")}>
              <FileText />
              {L("Текст", "Plain text")}
              <small>TXT</small>
            </button>
            <button disabled={busy} onClick={() => save("csv")}>
              <FileSpreadsheet />
              {L("Таблица", "Spreadsheet")}
              <small>CSV</small>
            </button>
          </div>
          {busy && (
            <p role="status">
              {archive.error
                ? L("Не удалось подготовить файл", "Could not create file")
                : L("Сохраняем…", "Saving…")}
            </p>
          )}
        </Dialog>
      )}
    </>
  );
}
