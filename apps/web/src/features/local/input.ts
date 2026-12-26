// Only local file I/O happens in the page. Some WebKit builds cannot read a
// File from a blob worker opened from file://, including files created there.
// Transferring the buffers avoids a second byte copy. Decoding and JSON parsing
// still run off the UI thread.
export const MAX_LOCAL_BYTES = 128 * 1024 * 1024;
export interface ExportBuffer {
  name: string;
  size: number;
  contents: ArrayBuffer;
}
export type ExportSource = File | ExportBuffer;

export async function prepareInputs(files: File[], current: () => boolean) {
  if (files.reduce((sum, file) => sum + file.size, 0) > MAX_LOCAL_BYTES) {
    return { error: "too_large" as const };
  }
  const batch: ExportBuffer[] = [];
  try {
    for (const file of files) {
      if (!current()) return;
      const contents = await file.arrayBuffer();
      if (contents.byteLength !== file.size) return { error: "read" as const };
      batch.push({ contents, name: file.name, size: contents.byteLength });
    }
    if (current()) return { files: batch };
  } catch {
    return { error: "read" as const };
  }
}
