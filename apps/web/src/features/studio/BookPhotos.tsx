import { useState } from "react";
import { ImagePlus, Images, X } from "lucide-react";
import { useFormat } from "../../shared/ui";
import { request } from "../library/bridge";
import { useStudio } from "./studioContext";
import type { Data } from "./study";
import { Attach, attachmentId } from "./Attachments";
import { uniquePhotos } from "./reading";

export function BookPhotos({
  ordered,
  linking,
  hold,
  pick,
}: {
  ordered: Data<"book">["sections"];
  linking: boolean;
  hold: (value: boolean) => void;
  pick: (i: number) => void;
}) {
  const { selection, album, setAlbum } = useStudio();
  const fmt = useFormat(),
    { L } = fmt;
  const [photoIssue, warn] = useState("");
  const libraryPhotos = ordered.flatMap((chapter) =>
    chapter.lines.filter((m) => m.kind === "photo" && attachmentId(m)),
  );
  function addPhotos(incoming: File[]) {
    const valid = incoming.filter((f) => /^image\/(jpeg|png|webp)$/.test(f.type));
    const unique = uniquePhotos([...album, ...valid]);
    setAlbum(unique.slice(0, 18));
    warn(
      unique.length > 18
        ? L("В книгу поместятся первые 18 добавленных фото.", "Only the first 18 added photos fit.")
        : valid.length < incoming.length
          ? L("Подойдут JPEG, PNG и WebP.", "Choose JPEG, PNG or WebP.")
          : "",
    );
    if (unique.length > album.length) pick(Number.MAX_SAFE_INTEGER);
  }
  async function importPhotos() {
    hold(true);
    warn("");
    const linked: File[] = [];
    try {
      for (const row of libraryPhotos) {
        const media = await request({ op: "media", uid: attachmentId(row) });
        const src = atob(media.url.split(",")[1]);
        const body = Uint8Array.from(src, (c) => c.charCodeAt(0));
        linked.push(
          new File(
            [body],
            L("Фото ", "Photo ") + fmt.date(row.time, true) + " (" + attachmentId(row) + ").jpg",
            { type: "image/jpeg", lastModified: row.time },
          ),
        );
      }
      addPhotos(linked);
    } catch {
      warn(
        L(
          "Проверьте, что фото остались в исходной папке.",
          "Make sure the photos are still in the export folder.",
        ),
      );
    } finally {
      hold(false);
    }
  }
  return (
    <>
      <div className="book-files">
        <label className="btn">
          <ImagePlus />
          {L("Добавить фото", "Add photos")}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            onChange={(e) => {
              addPhotos(Array.from(e.target.files || []));
              e.target.value = "";
            }}
          />
        </label>
        <Attach compact />
        {selection.library && libraryPhotos.length > 0 && (
          <button className="btn" disabled={linking} onClick={importPhotos}>
            <Images />
            {L("Из библиотеки", "From library")}
          </button>
        )}
      </div>
      {photoIssue && (
        <p role="status" className="note">
          {photoIssue}
        </p>
      )}
      {album.map((file, i) => (
        <button
          key={i}
          aria-label={L("Убрать фото ", "Remove photo ") + file.name}
          className="remove-photo"
          onClick={() => setAlbum(album.filter((_, k) => k !== i))}
        >
          <span>{file.name}</span>
          <X size={14} />
        </button>
      ))}
    </>
  );
}
