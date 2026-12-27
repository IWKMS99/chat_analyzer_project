import { useRef, useEffect, useState } from "react";
import { useFormat } from "../../shared/ui";
import { W, H, paint, type Sheet } from "./book-layout";
import { type Edition, readingCopy } from "./reading";
import { download, canvasBlob, imagePdf } from "./paper";

export function useBookExport(
  sheets: Sheet[],
  edition: Edition,
  figures: number[],
  fail: (failed: boolean) => void,
) {
  const fmt = useFormat(),
    accent = edition.accent;
  const [progress, set] = useState<number>(),
    [popup, show] = useState(false);
  const job = useRef<AbortController>();
  useEffect(() => () => job.current?.abort(), []);
  const cancel = () => {
    job.current?.abort();
    show(false);
  };
  async function save(format: "pdf" | "html") {
    const control = new AbortController();
    job.current = control;
    const { signal } = control;
    set(0);
    fail(false);
    let saved = false;
    try {
      if (format === "pdf") {
        const el = document.createElement("canvas"),
          pages: Blob[] = [];
        for (const [i, page] of sheets.entries()) {
          signal.throwIfAborted();
          await paint(el, page, i, sheets.length, accent, figures, fmt);
          pages.push(await canvasBlob(el, "image/jpeg", 0.96));
          if (!signal.aborted) set(i + 1);
        }
        if (!signal.aborted) saved = await download(imagePdf(pages, W, H), "chat-book.pdf");
      } else {
        const html = await readingCopy(edition, fmt, signal, set);
        if (!signal.aborted) saved = await download(html, "chat-book.html");
      }
    } catch {
      if (!signal.aborted) fail(true);
    } finally {
      if (job.current === control) {
        set(undefined);
        if (saved) show(false);
      }
    }
  }
  return { progress, popup, show, cancel, save };
}
