// A native WebView does not necessarily have a browser download shelf.
// Pass bytes directly to a file picker. The page never learns the destination.
import { makeCsv } from "./shared/csv";
export { makeCsv } from "./shared/csv";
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

export function saveCsv(filename: string, rows: unknown[][]) {
  saveFile(filename, makeCsv(rows), "text/csv;charset=utf-8");
}
