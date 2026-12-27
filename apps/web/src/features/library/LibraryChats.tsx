import { useState } from "react";
import { LibraryBig } from "lucide-react";
import { Dialog, useFormat } from "../../shared/ui";
import { request, loadSelection, type Stored, type Overview } from "./bridge";
import type { RunTask } from "./useLibrarySession";
import { ChatRange } from "./ChatRange";
import { Directory } from "./Directory";

interface Props {
  chats: Stored[];
  run: RunTask;
  open: (file: File) => void;
  add: (target?: number) => void;
}
export function LibraryChats({ chats, run, open, add }: Props) {
  const { L } = useFormat();
  const [picked, mark] = useState<number[]>([]);
  const [room, view] = useState<{ items: Stored[]; summary: Overview }>();
  const [confirm, remove] = useState<Stored>();
  const load = (items: Stored[], from = "", to = "") =>
    run(async ({ cancelled, report }) => {
      const file = await loadSelection(items, from, to, cancelled, report);
      if (!cancelled()) open(file);
    });
  const inspect = (items: Stored[]) =>
    run(async ({ cancelled }) => {
      const selected =
        items.length === chats.length
          ? {}
          : items.length === 1
            ? { chat: items[0].id }
            : { chats: items.map((c) => c.id) };
      const summary = await request({ op: "overview", ...selected });
      if (cancelled()) return;
      view({ items, summary });
      window.scrollTo(0, 0);
    });
  if (!chats.length)
    return (
      <section className="panel empty-library">
        <LibraryBig size={32} />
        <h2>{L("Здесь появятся сохранённые чаты", "Your saved chats will appear here")}</h2>
        <p>
          {L(
            "Выберите result.json из Telegram Desktop. Для голоса и фото оставьте папки с вложениями рядом с файлом. Вложения останутся в исходной папке.",
            "Import a Telegram Desktop result.json. Keep the export folders beside it for voice notes and photos. Attachments stay in their original location.",
          )}
        </p>
        <button className="btn primary" onClick={() => add()}>
          {L("Выбрать файл", "Choose file")}
        </button>
      </section>
    );
  if (room)
    return (
      <ChatRange
        room={room.items}
        summary={room.summary}
        open={(from, to) => load(room.items, from, to)}
        update={room.items.length === 1 ? () => add(room.items[0].id) : undefined}
        close={() => view(undefined)}
      />
    );
  return (
    <>
      <Directory chats={chats} picked={picked} mark={mark} open={load} inspect={inspect} remove={remove} />
      {confirm && (
        <Dialog
          title={L("Убрать чат из библиотеки?", "Remove saved chat?")}
          onClose={() => remove(undefined)}
        >
          <strong>{confirm.name}</strong>
          <p>
            {L(
              "Удалятся записи и расшифровки из базы. Исходные файлы останутся на диске.",
              "The database entries and transcripts will be deleted. Original files stay on disk.",
            )}
          </p>
          <button
            className="btn danger"
            onClick={() => {
              remove(undefined);
              run(async ({ setStatus }) => {
                setStatus(await request({ op: "remove", chat: confirm.id }));

                mark([]);
              });
            }}
          >
            {L("Удалить из библиотеки", "Remove from library")}
          </button>
        </Dialog>
      )}
    </>
  );
}
