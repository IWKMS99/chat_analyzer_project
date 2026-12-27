// A native WebView does not necessarily have a browser download shelf.
// Pass bytes directly to a file picker. The page never learns the destination.
import { desktop } from "./features/app/hooks/useUrlState";
type NativeExport = {
  core: {
    invoke: (
      command: string,
      body: Uint8Array,
      options: { headers: Record<string, string> },
    ) => Promise<boolean>;
  };
};
export async function download(content: Blob, filename: string) {
  if (desktop) {
    try {
      const api = (window as unknown as { __TAURI__: NativeExport }).__TAURI__;
      return await api.core.invoke("save_output", new Uint8Array(await content.arrayBuffer()), {
        headers: { "x-export-name": filename },
      });
    } catch (error) {
      window.dispatchEvent(
        new CustomEvent("save-error", {
          detail: String(error) === "extension" ? filename.slice(filename.lastIndexOf(".")) : "",
        }),
      );
      return false;
    }
  }
  const link = document.createElement("a");
  link.href = URL.createObjectURL(content);
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
  return true;
}
export function saveFile(filename: string, content: string, mime: string) {
  return download(new Blob([content], { type: mime }), filename);
}

function csvCell(value: unknown) {
  let text = value == null ? "" : typeof value === "object" ? JSON.stringify(value) : String(value);
  // Treat cells from a chat as text even in spreadsheet programs that evaluate formulas.
  // eslint-disable-next-line no-control-regex -- CSV readers may skip leading control bytes.
  if (typeof value !== "number" && /^[\s\u0000-\u001f]*[=+\-@＝＋－＠]/u.test(text)) text = "'" + text;
  return '"' + text.replace(/"/g, '""') + '"';
}

export function makeCsv(rows: unknown[][]) {
  return "\uFEFF" + rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
}

export function saveCsv(filename: string, rows: unknown[][]) {
  saveFile(filename, makeCsv(rows), "text/csv;charset=utf-8");
}
