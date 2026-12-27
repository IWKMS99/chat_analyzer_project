import { FolderOpen, Download, Check } from "lucide-react";
import { Panel, useFormat } from "../../shared/ui";
import { modelLabels, type Status, type ModelId } from "./bridge";

export function Models({
  models,
  install,
}: {
  models: Status["models"];
  install: (model: ModelId, local?: boolean) => void;
}) {
  const { L } = useFormat();
  return (
    <Panel title={L("Локальные модели", "Local models")}>
      <p className="muted">
        {L(
          "Скачайте модель с Hugging Face или выберите папку с её файлами. Переписка и голосовые останутся на компьютере.",
          "Download a model from Hugging Face or select a folder with its files. Messages and voice notes stay on this device.",
        )}
      </p>
      {models.map((m) => (
        <div className="model-row" key={m.id}>
          <div>
            <b>{modelLabels[m.id]}</b>
            <p>
              {m.id.includes("e5")
                ? L("Поиск по смыслу", "Semantic search")
                : m.id.includes("tiny")
                  ? L("Быстрая расшифровка", "Faster transcription")
                  : L("Более точная расшифровка", "Higher accuracy transcription")}{" "}
              · {Math.ceil(m.size / 1048576)} {L("МиБ", "MiB")}
            </p>
          </div>
          {m.ready ? (
            <span className="ready">
              <Check />
              {L("Установлена", "Installed")}
            </span>
          ) : (
            <button className="btn" onClick={() => install(m.id)}>
              <Download />
              {L("Скачать", "Download")}
            </button>
          )}
          <button className="btn" onClick={() => install(m.id, true)}>
            <FolderOpen />
            {L("Из папки", "From folder")}
          </button>
        </div>
      ))}
    </Panel>
  );
}
