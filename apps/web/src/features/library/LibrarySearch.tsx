import { ArrowRight, Search, Mic } from "lucide-react";
import { useFormat } from "../../shared/ui";
import { SearchFilters, FilterToggle, filterCount } from "../../shared/SearchFilters";
import { modelLabels, type Stored } from "./bridge";
import { useLibrarySearch, type SearchProps, type LibraryQuery } from "./useLibrarySearch";
import { SearchResults } from "./SearchResults";

type OpenModels = () => void;
export function LibrarySearch(props: SearchProps & { openModels: OpenModels }) {
  const state = useLibrarySearch(props);
  return (
    <div className="stack">
      <SearchForm state={state} chats={props.status.chats} openModels={props.openModels} />
      {props.tab === "voices" && <VoiceTools state={state} openModels={props.openModels} />}
      {state.page && <SearchResults state={state} page={state.page} />}
    </div>
  );
}
function SearchForm({
  state,
  chats,
  openModels,
}: {
  state: LibraryQuery;
  chats: Stored[];
  openModels: OpenModels;
}) {
  const { L, num } = useFormat();
  const { q, mediaKind, scope, semantic, filters, hasIndex, scopeChats, expanded, toggle, index, disabled } =
    state;
  return (
    <>
      <form
        className="lookup"
        id="library-question"
        onSubmit={(e) => {
          e.preventDefault();
          state.search();
        }}
      >
        <label>
          <Search />
          <input
            className="field"
            type="search"
            aria-label={L("Запрос по библиотеке", "Library search")}
            placeholder={
              mediaKind
                ? L("По тексту или расшифровке", "Caption or transcript")
                : semantic
                  ? L("Спросите о переписке", "Ask your archive")
                  : L("Слова из переписки", "Type words to match")
            }
            maxLength={512}
            value={q}
            onChange={(e) => state.changeQuery(e.target.value)}
          />
        </label>
        <select
          className="field"
          aria-label={L("Чат", "Chat")}
          value={scope}
          onChange={(e) => state.changeScope(+e.target.value)}
        >
          <option value={0}>{L("Все чаты", "All chats")}</option>
          {chats.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <button className="btn primary" disabled={disabled}>
          {L("Найти", "Search")}
        </button>
      </form>
      <div className="account-filter query-row">
        <FilterToggle expanded={expanded} toggle={toggle} value={filters} />
        {filterCount(filters) > 0 && (
          <button className="go" onClick={state.reset}>
            {L("Сбросить", "Reset")}
          </button>
        )}
        {!mediaKind && (
          <>
            <label className="check-row">
              <input
                type="checkbox"
                checked={semantic}
                onChange={(e) => state.changeMode(e.target.checked)}
              />
              {L("По смыслу", "Semantic search")}
            </label>
            {semantic &&
              (hasIndex ? (
                <>
                  <button className="btn" onClick={index}>
                    {L("Обновить индекс", "Update index")}
                  </button>
                  <small>
                    {L("В индексе", "Indexed")} · {num(scopeChats.reduce((n, c) => n + c.vectors, 0))}
                  </small>
                </>
              ) : (
                <button className="go" onClick={openModels}>
                  {L("Установить Multilingual E5", "Install Multilingual E5")} <ArrowRight size={16} />
                </button>
              ))}
          </>
        )}
      </div>
      <SearchFilters
        expanded={expanded}
        value={filters}
        change={state.setFilters}
        media={mediaKind}
        form="library-question"
      />
    </>
  );
}
function VoiceTools({ state, openModels }: { state: LibraryQuery; openModels: OpenModels }) {
  const { L, num } = useFormat();
  const { scopeChats, available, speechModel, locale, hasSpeech, speech, recognizer, language } = state;
  return (
    <section className="panel voice-tools">
      <h2>{L("Распознавание голоса", "Speech recognition")}</h2>
      <div className="account-filter">
        <small>
          {L("Файлов", "Files")} · {num(scopeChats.reduce((n, c) => n + c.linked, 0))}
        </small>
        <small>
          {L("Расшифровок", "Transcripts")} · {num(scopeChats.reduce((n, c) => n + c.transcripts, 0))}
        </small>
        {hasSpeech ? (
          <>
            <select
              aria-label={L("Модель", "Model")}
              className="field"
              value={speechModel}
              onChange={(e) => recognizer(e.target.value)}
            >
              {available.map((m) => (
                <option key={m.id} value={m.id}>
                  {modelLabels[m.id]}
                </option>
              ))}
            </select>
            <select
              aria-label={L("Язык записи", "Audio language")}
              className="field"
              value={locale}
              onChange={(e) => language(e.target.value)}
            >
              <option value="">{L("Определить язык", "Detect language")}</option>
              <option value="ru">Русский</option>
              <option value="en">English</option>
            </select>
            <button className="btn" disabled={!scopeChats.some((c) => c.linked)} onClick={() => speech()}>
              <Mic />
              {L("Расшифровать новые", "Transcribe new")}
            </button>
          </>
        ) : (
          <button className="go" onClick={openModels}>
            {L("Установить Whisper", "Install Whisper")}
            <ArrowRight size={14} />
          </button>
        )}
      </div>
      <p className="note">
        {L(
          "Для расшифровки нужны голосовые из экспорта Telegram. Перед цитированием сверьте текст с записью.",
          "Voice files from the Telegram export are required. Listen before quoting a transcription.",
        )}
      </p>
    </section>
  );
}
