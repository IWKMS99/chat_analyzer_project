import { createContext, useContext, useEffect, useState } from "react";
import type { Page } from "../app/hooks/useUrlState";
import type { SectionKey } from "./memories";
import type { Archive, Selection } from "../local/useArchive";
import type { Args, Data, Task, StudyRequest } from "./study";
export type BookDraft = {
  title?: string;
  note?: string;
  skip: string[];
  omit: string[];
  titles: Record<string, string>;
  color?: string;
  order?: SectionKey[];
};
export type ChatProps = {
  librarySearch: (query: string) => void;
  archive: Archive;
  selection: Selection;
  go: (p: Page) => void;
};
export type Session = ChatProps & {
  inspect: (id: string, chat?: number, startInThread?: boolean) => void;
  saved: string[];
  bookDraft: BookDraft;
  setBookDraft: (v: BookDraft) => void;
  toggle: (id: string) => void;
  attachments: Map<string, File>;
  attach: (files: FileList) => void;
  clearMedia: () => void;
  album: File[];
  setAlbum: (files: File[]) => void;
};
export const Studio = createContext<Session | null>(null);
export function useStudio() {
  const studio = useContext(Studio);
  if (!studio) throw Error("Missing archive session");
  return studio;
}

export function useStudy<K extends Task>(op: K, args: Args<K>, enabled = true) {
  const {
    archive: { send },
    selection,
  } = useStudio();
  const payload = JSON.stringify({ op, args });
  const key = selection.key + ";" + payload;
  const [state, set] = useState<{ key: string; data: Data<K> }>();
  useEffect(() => {
    if (!enabled) return;
    const request = JSON.parse(payload) as StudyRequest;
    return send({ type: "study", request }, (response) => {
      if (response.type === "study") set({ key, data: response.result as Data<K> });
    });
  }, [send, key, enabled, payload]);
  return enabled && state?.key === key ? state.data : undefined;
}

export type StoredDraft = Pick<Session, "bookDraft" | "album" | "saved" | "attachments">;
