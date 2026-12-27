import { useEffect, useState } from "react";
import { Dialog } from "../../shared/ui";
import { useI18n } from "../i18n/useI18n";
import { ArchiveDialog, HelpDialog } from "../local/ArchiveDialog";
import type { Archive } from "../local/useArchive";
import { desktop, type Page } from "./hooks/useUrlState";
export type WorkspaceDialog = "open" | "help" | "privacy" | "chats" | "clear" | "menu" | null;
interface Props {
  dialog: WorkspaceDialog;
  archive: Archive;
  close: () => void;
  go: (page: Page) => void;
  open: (file?: File, index?: number, extra?: File[]) => void;
}
export function WorkspaceDialogs({ archive, dialog, close, go, open }: Props) {
  const { L } = useI18n();
  const { selection, loading } = archive;
  const closeLabel = selection?.library
    ? L("Закрыть отчёт", "Close report")
    : L("Закрыть файл", "Close file");

  const [saveError, setSaveError] = useState<string>();
  useEffect(() => {
    const failed = (e: Event) => setSaveError((e as CustomEvent<string>).detail || "");
    window.addEventListener("save-error", failed);
    return () => window.removeEventListener("save-error", failed);
  }, []);

  return (
    <>
      {(dialog === "open" || dialog === "chats") && (
        <ArchiveDialog
          onClose={close}
          open={open}
          selection={selection}
          library={
            desktop
              ? () => {
                  close();
                  go("library");
                }
              : undefined
          }
          picker={dialog === "chats"}
          loading={loading}
        />
      )}
      {(dialog === "help" || dialog === "privacy") && (
        <HelpDialog privacy={dialog === "privacy"} onClose={close} />
      )}
      {dialog === "clear" && (
        <Dialog title={closeLabel + "?"} onClose={close}>
          <p>
            {selection?.library
              ? L(
                  "Черновик книги и закладки исчезнут. Переписка сохранится в библиотеке. Чтобы закрыть доступ, нажмите на замок вверху.",
                  "The book draft and bookmarks will be cleared. Your library stays open. Use the lock in the toolbar to lock it.",
                )
              : L(
                  "Черновики книг и закладки исчезнут. Исходные файлы останутся на устройстве.",
                  "Book drafts and bookmarks will be cleared. Your original files stay on this device.",
                )}
          </p>
          <button
            className="btn primary"
            onClick={() => {
              close();
              archive.reset();
              go("overview");
            }}
          >
            {closeLabel}
          </button>
        </Dialog>
      )}
      {saveError !== undefined && (
        <Dialog
          title={L("Не удалось сохранить файл", "Could not save the file")}
          onClose={() => setSaveError(undefined)}
        >
          <p>
            {saveError
              ? L("Оставьте расширение ", "Keep the file extension ") +
                saveError +
                L(" и попробуйте снова.", " and try again.")
              : L(
                  "Проверьте свободное место и доступ к папке. Попробуйте сохранить файл в другую папку.",
                  "Check the available space and folder permissions. Try saving to another folder.",
                )}
          </p>
          <button className="btn primary" onClick={() => setSaveError(undefined)}>
            {L("Понятно", "OK")}
          </button>
        </Dialog>
      )}
    </>
  );
}
