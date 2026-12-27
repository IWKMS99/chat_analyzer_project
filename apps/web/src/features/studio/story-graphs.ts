export type Visual =
  "timeline" | "density" | "hours" | "weekday" | "voice" | "words" | "type" | "quote" | "award";
type Graph = { visual: Visual; series?: number[]; axis?: string[]; caption?: string };

const reveal = (progress: number, idx: number, count: number) => {
  const t = Math.max(0, Math.min(1, progress * 1.65 - (idx / Math.max(1, count - 1)) * 0.65));
  return 1 - (1 - t) ** 3;
};

// Render from aggregates only. A voice chart shows duration over time,
// never simulated audio. Likewise the tiles represent actual active days.
export function graph(ctx: CanvasRenderingContext2D, slide: Graph, ink: string, progress: number) {
  const values = slide.series;
  if (!values?.length || !Math.max(...values)) return;
  const max = Math.max(1, ...values),
    n = values.length;
  const x = 78,
    y = 1070,
    w = 744,
    h = 220;
  const space = w / n;
  ctx.save();
  ctx.fillStyle = ctx.strokeStyle = ink;
  ctx.lineCap = "round";
  const block = (left: number, top: number, width: number, height: number, gap = 7) => {
    ctx.beginPath();
    ctx.roundRect(left, top, width, height, Math.max(0, Math.min(width / 2, height / 2, gap)));
    ctx.fill();
  };
  if (slide.visual === "timeline" && n >= 2) {
    const pts = values.map((value, i) => ({
      x: x + (i * w) / (n - 1),
      y: y + h - ((h * value) / max) * reveal(progress, i, n),
    }));
    ctx.beginPath();
    ctx.moveTo(x, y + h);
    for (const p of pts) ctx.lineTo(p.x, p.y);
    ctx.lineTo(x + w, y + h);
    ctx.closePath();
    ctx.globalAlpha = 0.12;
    ctx.fill();
    ctx.globalAlpha = 0.92;
    ctx.lineWidth = 5;
    ctx.lineJoin = "round";
    ctx.beginPath();
    for (const [i, p] of pts.entries()) {
      if (i) ctx.lineTo(p.x, p.y);
      else ctx.moveTo(p.x, p.y);
    }
    ctx.stroke();
    const peak = pts[values.indexOf(max)];
    ctx.beginPath();
    ctx.arc(peak.x, peak.y, 10, 0, Math.PI * 2);
    ctx.fill();
  } else if (slide.visual === "density") {
    const columns = Math.max(1, Math.ceil(n / 7)),
      cell = Math.min(32, (w + 6) / columns);
    const offset = x + (w - columns * cell) / 2;
    values.forEach((count, i) => {
      const u = reveal(progress, i, n);
      ctx.globalAlpha = 0.1 + ((0.84 * count) / max) * u;
      block(offset + Math.floor(i / 7) * cell, y + (i % 7) * cell, cell - 5, cell - 5, 5);
    });
  } else if (slide.visual === "voice") {
    values.forEach((value, i) => {
      const half = 3 + (value / max) * h * 0.5 * reveal(progress, i, n);
      const width = Math.min(23, space * 0.67);
      ctx.globalAlpha = 0.26 + (0.74 * value) / max;
      block(x + (i + 0.5) * space - width / 2, y + h / 2 - half, width, half * 2, 14);
    });
  } else {
    const wide = n <= 7;
    values.forEach((value, i) => {
      const height = 5 + (h - 5) * (value / max) * reveal(progress, i, n);
      const width = Math.min(space * (wide ? 0.65 : 0.75), wide ? 98 : 38);
      ctx.globalAlpha = value === max ? 1 : 0.25 + (0.42 * value) / max;
      block(x + (i + 0.5) * space - width / 2, y + h - height, width, height, wide ? 10 : 6);
    });
  }
  ctx.globalAlpha = 0.86;
  ctx.font = '510 26px "DM Sans", Inter, Arial, sans-serif';
  if (slide.axis?.length) {
    const labels = slide.axis;
    labels.forEach((s, i) => {
      ctx.textAlign = "center";
      ctx.fillText(s, x + space * (i + 0.5), y + h + 46, Math.max(54, space - 4));
    });
  }
  if (slide.caption) {
    ctx.textAlign = "left";
    ctx.fillText(slide.caption, x, y + h + (slide.axis?.length ? 98 : 56), w);
  }
  ctx.restore();
}
