import { useEffect, useState, type ReactNode } from "react";
import type { Page } from "../app/hooks/useUrlState";
import { groupFor, useSections, Subnav } from "./navigation";
import {
  Studio,
  useStudio,
  type ChatProps,
  type StoredDraft,
  type Session,
  type BookDraft,
} from "./studioContext";
import { ContextView } from "./Transcript";
export type { StoredDraft } from "./studioContext";
export { LineActions } from "./Transcript";
export function StudioProvider({
  children,
  drafts,
  ...props
}: ChatProps & { children: ReactNode; drafts: Map<number, StoredDraft> }) {
  const room = props.selection.info.index;
  const restore = drafts.get(room);
  const [active, inspect] = useState<{ id: string; chat?: number; startInThread?: boolean }>();
  const [saved, setSaved] = useState<string[]>(restore?.saved ?? []);
  const [attachments, setFiles] = useState(restore?.attachments ?? new Map<string, File>());
  const [album, setAlbum] = useState<File[]>(restore?.album ?? []);
  const [bookDraft, setBookDraft] = useState<BookDraft>(
    restore?.bookDraft ?? { skip: [], omit: [], titles: {} },
  );
  useEffect(() => {
    drafts.set(room, { bookDraft, saved, attachments, album });
  }, [drafts, room, bookDraft, saved, attachments, album]);
  const context: Session = {
    ...props,
    bookDraft,
    setBookDraft,
    inspect: (id, chat, startInThread) => inspect({ id, chat, startInThread }),
    saved,
    toggle: (id) => setSaved((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id])),
    attachments,
    attach: (files) => {
      const paths = new Map<string, File>(),
        names = new Set<string>(),
        duplicates = new Set<string>();
      for (const f of Array.from(files)) {
        if (
          !/^(image\/(?:png|jpe?g|webp)|audio\/|video\/ogg)/i.test(f.type) &&
          !/\.(?:ogg|oga|opus)$/i.test(f.name)
        )
          continue;
        const path = f.webkitRelativePath.split("/").slice(1).join("/");
        if (path) paths.set(path, f);
        if (names.has(f.name)) duplicates.add(f.name);
        else paths.set(f.name, f);
        names.add(f.name);
      }
      for (const d of duplicates) paths.delete(d);
      setFiles(paths);
    },
    clearMedia: () => setFiles(new Map()),
    album,
    setAlbum,
  };
  return (
    <Studio.Provider value={context}>
      {children}
      {active && (
        <ContextView
          key={(active.chat ?? -1) + "/" + active.id}
          {...active}
          close={() => inspect(undefined)}
        />
      )}
    </Studio.Provider>
  );
}

export function StudioHeading({ page, children }: { page: Page; children?: ReactNode }) {
  const { go } = useStudio();
  const { labels } = useSections();
  if (page === "quiz")
    return (
      <div className="heading">
        <h1>{labels[groupFor(page)]}</h1>
      </div>
    );
  return (
    <div className="heading section-bar">
      <Subnav page={page} go={go} />
      {children}
    </div>
  );
}
