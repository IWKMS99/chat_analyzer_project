// Self-contained exports. Only encoded pixels, dimensions and page numbers enter the PDF.
export function download(blob: Blob, filename: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}

export async function canvasBlob(canvas: HTMLCanvasElement, mime = "image/png", quality = 0.94) {
  // Repeated canvas.toBlob jobs can spend several seconds per page waiting for
  // Chromium's idle encoder. Yield for progress and cancellation between fixed-size
  // pages, then take a single snapshot before the canvas is reused.
  await new Promise((resolve) => setTimeout(resolve, 0));
  const snapshot = canvas.toDataURL(mime, quality);
  if (!snapshot.startsWith("data:" + mime + ";base64,")) throw Error("canvas");
  const raw = atob(snapshot.slice(snapshot.indexOf(",") + 1));
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < bytes.length; i++) bytes[i] = raw.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}

export function imagePdf(images: Blob[], width: number, height: number) {
  // ISO A4 portrait, with the same aspect ratio as the source canvases.
  const chunks: BlobPart[] = [];
  let size = 0;
  const offsets: number[] = [0];
  function add(chunk: string | Blob) {
    chunks.push(chunk);
    size += typeof chunk === "string" ? chunk.length : chunk.size;
  }
  function object(id: number, text: string) {
    offsets[id] = size;
    add(id + " 0 obj\n" + text + "\nendobj\n");
  }
  add("%PDF-1.4\n%CA\n");
  object(1, "<< /Type /Catalog /Pages 2 0 R >>");
  object(
    2,
    "<< /Type /Pages /Count " +
      images.length +
      " /Kids [" +
      images.map((_, i) => 3 + i * 3 + " 0 R").join(" ") +
      "] >>",
  );
  images.forEach((jpeg, i) => {
    const n = 3 + i * 3;
    const draw = "q\n595.28 0 0 841.89 0 0 cm\n/Sheet Do\nQ\n";
    object(
      n,
      "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /Sheet " +
        (n + 2) +
        " 0 R >> >> /Contents " +
        (n + 1) +
        " 0 R >>",
    );
    object(n + 1, "<< /Length " + draw.length + " >>\nstream\n" + draw + "endstream");
    offsets[n + 2] = size;
    add(
      n +
        2 +
        " 0 obj\n<< /Type /XObject /Subtype /Image /Filter /DCTDecode /ColorSpace /DeviceRGB /BitsPerComponent 8 /Width " +
        width +
        " /Height " +
        height +
        " /Length " +
        jpeg.size +
        " >>\nstream\n",
    );
    add(jpeg);
    add("\nendstream\nendobj\n");
  });
  const start = size;
  add("xref\n0 " + offsets.length + "\n0000000000 65535 f \n");
  for (let i = 1; i < offsets.length; i++) add(("0000000000" + offsets[i]).slice(-10) + " 00000 n \n");
  add("trailer\n<< /Size " + offsets.length + " /Root 1 0 R >>\nstartxref\n" + start + "\n%%EOF\n");
  return new Blob(chunks, { type: "application/pdf" });
}

export const font = (size: number, weight = 500) =>
  weight + " " + size + 'px "DM Sans", Inter, Arial, sans-serif';
export function lineWrap(ctx: CanvasRenderingContext2D, text: string, width: number) {
  const lines: string[] = [];
  for (const paragraph of text.trim().split(/\n+/)) {
    let line = "";
    for (const word of paragraph.split(/\s+/)) {
      const next = line ? line + " " + word : word;
      if (ctx.measureText(next).width <= width) {
        line = next;
        continue;
      }
      if (line) lines.push(line);
      line = "";
      if (ctx.measureText(word).width <= width) {
        line = word;
        continue;
      }
      for (const ch of word) {
        if (ctx.measureText(line + ch).width > width) {
          lines.push(line);
          line = "";
        }
        line += ch;
      }
    }
    if (line) lines.push(line);
  }
  return lines;
}

export function fitted(
  ctx: CanvasRenderingContext2D,
  text: string,
  max: number,
  min: number,
  width: number,
  height: number,
  weight = 650,
) {
  let size = max,
    lines: string[] = [];
  for (;;) {
    ctx.font = font(size, weight);
    lines = lineWrap(ctx, text, width);
    if (lines.length * size * 1.17 <= height || size <= min) break;
    size = Math.max(min, size - 3);
  }
  const count = Math.max(1, Math.floor(height / (size * 1.17)));
  if (lines.length > count) {
    lines = lines.slice(0, count);
    lines[count - 1] = lines[count - 1].slice(0, -1) + "…";
  }
  return { size, lines };
}
