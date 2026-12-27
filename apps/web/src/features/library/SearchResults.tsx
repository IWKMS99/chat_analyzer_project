import { Dialog, Empty, useFormat } from "../../shared/ui";
import { clock } from "../../shared/timeline";
import { cut } from "../../shared/archive";
import { Attachment } from "./Attachment";
import type { LibraryQuery } from "./useLibrarySearch";

const pageSize = 40;
export function SearchResults({
  state,
  page,
}: {
  state: LibraryQuery;
  page: NonNullable<LibraryQuery["page"]>;
}) {
  const { L, date, duration, kinds } = useFormat();
  const { mediaKind, semantic, scopeChats, preview, inspect, speech, hasSpeech, close, search } = state;
  const { rows, offset } = page;
  const title = (id: number) => scopeChats.find((c) => c.id === id)?.name || "";
  const context = preview && "rows" in preview ? preview : undefined;
  const file = preview && "data" in preview ? preview : undefined;
  return (
    <>
      <section className="panel library-results">
        {rows.slice(0, pageSize).map((hit) => (
          <button className="hit" key={hit.uid} onClick={() => inspect(hit)}>
            <header>
              <strong>
                {title(hit.chat)} · {hit.name}
              </strong>
              <time>
                {date(hit.time, true)} · {clock(hit.time)}
              </time>
            </header>
            <p>
              {hit.kind === "voice"
                ? L("Голосовое", "Voice") + " · " + duration(hit.duration) + "   "
                : hit.kind === "photo"
                  ? L("Фото", "Photo") + "   "
                  : ""}
              {cut(hit.text || hit.transcript || kinds[hit.kind], 420)}
            </p>
            {mediaKind && !hit.hasFile && <small>{L("Нет файла в выгрузке", "Missing media file")}</small>}
          </button>
        ))}
        {rows.length === 0 && (
          <Empty>
            {semantic && !mediaKind && !scopeChats.some((c) => c.vectors > 0)
              ? L("Сначала обновите индекс нужных чатов.", "Update the index for the selected chats first.")
              : L("Ничего не найдено.", "No matches.")}
          </Empty>
        )}
        {(offset > 0 || rows.length > pageSize) && (
          <div className="actions">
            <button className="btn" disabled={offset === 0} onClick={() => search(offset - pageSize)}>
              {L("Назад", "Previous")}
            </button>
            <button
              className="btn"
              disabled={rows.length <= pageSize}
              onClick={() => search(offset + pageSize)}
            >
              {L("Дальше", "Next")}
            </button>
          </div>
        )}
      </section>
      {context && (
        <Dialog title={title(context.hit.chat)} className="context-popup" onClose={close}>
          <div className="transcript">
            {context.rows.map((r) => (
              <article key={r.uid} className={r.uid === context.hit.uid ? "highlight" : ""}>
                <div className="line-heading">
                  <b>{r.name}</b>
                  <time>
                    {date(r.time, true)} · {clock(r.time)}
                  </time>
                </div>
                <p>{r.text || r.transcript || kinds[r.kind]}</p>
                {r.hasFile && (
                  <button className="go" onClick={() => inspect(r, true)}>
                    {L("Открыть вложение", "Open attachment")}
                  </button>
                )}
              </article>
            ))}
          </div>
        </Dialog>
      )}
      {file && (
        <Attachment hit={file.hit} media={file.data} close={close} speech={hasSpeech ? speech : undefined} />
      )}
    </>
  );
}
