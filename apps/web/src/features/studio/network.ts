import type { Data } from "./study";
type Node = Data<"connections">["nodes"][number];
type Edge = Data<"connections">["edges"][number];

// Communities are useful only when there are more replies inside a group than
// its members' overall activity would predict. Greedy modularity uses the sum
// of both directions. Arrows and totals in the report are still directional.
export function communities(strength: number[][]) {
  const degree = strength.map((row) => row.reduce((sum, w) => sum + w, 0));
  const total = degree.reduce((a, b) => a + b, 0);
  const parts = strength.map((_, i) => [i]);
  while (total > 0 && parts.length > 1) {
    let gain = 0,
      a = -1,
      b = -1;
    for (let i = 0; i < parts.length; i++)
      for (let j = i + 1; j < parts.length; j++) {
        let delta = 0;
        for (const u of parts[i])
          for (const v of parts[j]) {
            delta += strength[u][v] - (degree[u] * degree[v]) / total;
          }
        if (delta > gain + 1e-6) {
          gain = delta;
          a = i;
          b = j;
        }
      }
    if (a === -1) break;
    parts[a].push(...parts[b]);
    parts.splice(b, 1);
  }
  return parts;
}

export function placeNetwork(nodes: Node[], edges: Edge[], compact: boolean, focus?: string) {
  const index = new Map(nodes.map((n, i) => [n.id, i]));
  const strengths = nodes.map(() => nodes.map(() => 0));
  for (const e of edges) {
    const a = index.get(e.from),
      b = index.get(e.to);
    if (a === undefined || b === undefined) continue;
    strengths[a][b] += e.count;
    strengths[b][a] += e.count;
  }
  const parts = communities(strengths);
  const groups = nodes.map((_, i) => parts.findIndex((g) => g.includes(i)));
  const activeGroups = parts.filter((g) => g.length > 1);
  const count = nodes.length;
  const w = compact ? 360 : 680,
    h = count < 3 ? (compact ? 190 : 275) : compact ? 350 : 458;
  const max = Math.max(1, ...nodes.map((n) => n.count));
  const degree = strengths.map((row) => row.reduce((s, x) => s + x, 0));
  const center = focus ? (index.get(focus) ?? 0) : degree.indexOf(Math.max(...degree));
  // Use a radial arrangement for a clear focal point, leaving room for labels
  // outside the ring. Positions remain fixed during playback.
  const hub = count >= 5 ? center : -1;
  const order = nodes
    .map((_, i) => i)
    .filter((i) => i !== hub)
    .sort((a, b) => groups[a] - groups[b] || b - a);
  const dense = count > (compact ? 9 : 12);
  const pts = nodes.map((node, i) => {
    const angle = (order.indexOf(i) * 2 * Math.PI) / order.length - (count === 2 ? Math.PI : Math.PI / 2);
    const r = (compact ? 14 : 18) + Math.sqrt(node.count / max) * (compact ? 8 : 14);
    const dx = Math.cos(angle),
      dy = Math.sin(angle);
    const x = i === hub ? w / 2 : w / 2 + dx * (count === 2 ? w * 0.25 : w / 2 - (compact ? 47 : 78));
    const y = i === hub ? h / 2 : h / 2 + dy * (h / 2 - (compact ? 56 : 64));
    return {
      x,
      y,
      r: dense ? r * 0.76 : r,
      group: groups[i],
      labelBelow: i === hub || dy >= -0.06,
      hub: i === hub,
    };
  });
  return { pts, index, w, h, dense, communities: activeGroups };
}
