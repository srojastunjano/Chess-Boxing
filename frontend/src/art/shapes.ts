// Drawing helpers for the character kit: seeded wobble, hand-painted flat fills with one shade band, rubber-hose limbs.
import { PALETTE } from "@chess-boxing/types/palette";

export type Pt = [number, number];

/** A closed outline in units of `size`. `round` > 0 gives a corner-rounded polygon; otherwise a smooth blob through the points. */
export interface Shape {
  pts: Pt[];
  round?: number;
}

export interface Fill {
  base: string;
  shade: string;
  highlight?: string;
}

/** The colors a character is drawn with; a `TeamPalette` fits, and so does the ember palette with its lifted body fill. */
export interface TeamColors {
  base: string;
  shade: string;
  highlight: string;
}

/** Everything a part needs to draw itself; coordinates passed to helpers are in units of `size`. */
export interface Env {
  ctx: CanvasRenderingContext2D;
  /** Character size in px. */
  u: number;
  /** Ink outline width in px. */
  lw: number;
  team: TeamColors;
  /** Per-piece seed so wobble differs between pieces but never between frames. */
  seed: number;
  /** Ember (P2) draws angular horn/flame shapes, forest (P1) rounded leaf shapes. */
  ember: boolean;
  /** Fill of the team shape motifs (leaf, horn, flame). */
  motif: Fill;
  /** -1 when the part is drawn mirrored (the context is already flipped); keeps the light on the upper left. */
  flip?: 1 | -1;
  /** Set for the halo pass: parts only stroke their silhouette, this many px wider than the ink outline on each side. */
  halo?: number;
}

export const teamFill = (t: TeamColors): Fill => ({ base: t.base, shade: t.shade, highlight: t.highlight });
export const skinFill: Fill = { base: PALETTE.skin, shade: PALETTE.skinShade };

/** Deterministic hash to [-1, 1]. */
export function hash(n: number): number {
  let h = Math.imul(n | 0, 0x9e3779b1) ^ 0x85ebca6b;
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h ^= h >>> 12;
  return ((h >>> 0) / 4294967295) * 2 - 1;
}

export function ellipse(cx: number, cy: number, rx: number, ry: number, n = 10): Pt[] {
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    return [cx + Math.cos(a) * rx, cy + Math.sin(a) * ry] as Pt;
  });
}

const bounds = (pts: Pt[]) => {
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
};

const mid = (a: Pt, b: Pt): Pt => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];

/** Traces the (wobbled) outline in px. Wobble scales with the part so small parts stay tidy. */
function trace(e: Env, shape: Shape, id: number): void {
  const { ctx, u } = e;
  const b = bounds(shape.pts);
  const amp = Math.min(0.007, Math.min(b.w, b.h) * 0.05);
  const seed = e.seed * 97 + id * 13;
  const p = shape.pts.map(
    ([x, y], i) => [(x + hash(seed + i * 2) * amp) * u, (y + hash(seed + i * 2 + 1) * amp) * u] as Pt,
  );
  const n = p.length;
  ctx.beginPath();
  if (shape.round) {
    const r = shape.round * u;
    const start = mid(p[n - 1], p[0]);
    ctx.moveTo(start[0], start[1]);
    for (let i = 0; i < n; i++) {
      const next = mid(p[i], p[(i + 1) % n]);
      ctx.arcTo(p[i][0], p[i][1], next[0], next[1], r);
    }
  } else {
    const start = mid(p[n - 1], p[0]);
    ctx.moveTo(start[0], start[1]);
    for (let i = 0; i < n; i++) {
      const next = mid(p[i], p[(i + 1) % n]);
      ctx.quadraticCurveTo(p[i][0], p[i][1], next[0], next[1]);
    }
  }
  ctx.closePath();
}

/** Flat fill, one shade band away from a top-left light, a small highlight, thick ink outline. */
export function paint(e: Env, shape: Shape, fill: Fill, id: number): void {
  const { ctx, u, lw } = e;
  if (e.halo !== undefined) {
    ctx.save();
    trace(e, shape, id);
    ctx.strokeStyle = PALETTE.parchment;
    ctx.lineWidth = lw + e.halo * 2;
    ctx.lineJoin = "round";
    ctx.stroke();
    ctx.restore();
    return;
  }
  const f = e.flip ?? 1;
  const b = bounds(shape.pts);
  const bx = b.x * u;
  const by = b.y * u;
  const bw = b.w * u;
  const bh = b.h * u;
  ctx.save();
  trace(e, shape, id);
  ctx.clip();
  ctx.fillStyle = fill.shade;
  ctx.fillRect(bx - lw, by - lw, bw + lw * 2, bh + lw * 2);
  ctx.translate(-bw * 0.14 * f, -bh * 0.1);
  trace(e, shape, id);
  ctx.fillStyle = fill.base;
  ctx.fill();
  ctx.restore();
  if (fill.highlight) {
    ctx.save();
    trace(e, shape, id);
    ctx.clip();
    ctx.fillStyle = fill.highlight;
    ctx.beginPath();
    ctx.ellipse(f > 0 ? bx + bw * 0.3 : bx + bw * 0.7, by + bh * 0.22, bw * 0.11, bh * 0.06, -0.5 * f, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.save();
  trace(e, shape, id);
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = lw;
  ctx.lineJoin = "round";
  ctx.stroke();
  ctx.restore();
}

/** The lit (upper-left) edge of a body, `width` px thick, just inside the outline; the team rim cue. */
export function litEdge(e: Env, body: Shape, id: number, color: string, width: number): void {
  if (e.halo !== undefined) return;
  const { ctx, u } = e;
  const edge = body.pts
    .filter(([x, y]) => x <= 0 && y < -0.2)
    .sort((a, b) => b[1] - a[1])
    .map(([x, y]) => [(x + 0.02) * u, (y + 0.02) * u] as Pt);
  ctx.save();
  trace(e, body, id);
  ctx.clip();
  ctx.beginPath();
  ctx.moveTo(edge[0][0], edge[0][1]);
  for (let i = 1; i < edge.length - 1; i++) {
    const next = mid(edge[i], edge[i + 1]);
    ctx.quadraticCurveTo(edge[i][0], edge[i][1], next[0], next[1]);
  }
  ctx.lineTo(edge[edge.length - 1][0], edge[edge.length - 1][1]);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.stroke();
  ctx.restore();
}

/** A thick stroke with an ink outline, through 2 points (straight) or 3 (quadratic, middle is the control). */
export function stroke(e: Env, pts: Pt[], color: string, width: number): void {
  const { ctx, u, lw } = e;
  const trail = () => {
    ctx.beginPath();
    ctx.moveTo(pts[0][0] * u, pts[0][1] * u);
    if (pts.length === 3) ctx.quadraticCurveTo(pts[1][0] * u, pts[1][1] * u, pts[2][0] * u, pts[2][1] * u);
    else for (const p of pts.slice(1)) ctx.lineTo(p[0] * u, p[1] * u);
  };
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = e.halo !== undefined ? PALETTE.parchment : PALETTE.ink;
  ctx.lineWidth = width * u + lw * 1.6 + (e.halo ?? 0) * 2;
  trail();
  ctx.stroke();
  if (e.halo !== undefined) {
    ctx.restore();
    return;
  }
  ctx.strokeStyle = color;
  ctx.lineWidth = width * u;
  trail();
  ctx.stroke();
  ctx.restore();
}

/** Rubber-hose arm from `from` toward angle `ang`: a smooth noodle (no elbow) ending in a round skin mitten. */
export function arm(e: Env, from: Pt, ang: number, len: number, side: -1 | 1, id: number): void {
  const dx = Math.cos(ang);
  const dy = Math.sin(ang);
  const to: Pt = [from[0] + dx * len, from[1] + dy * len];
  const bow = -side * len * 0.22 + hash(e.seed + id) * len * 0.04;
  const ctrl: Pt = [(from[0] + to[0]) / 2 - dy * bow, (from[1] + to[1]) / 2 + dx * bow];
  stroke(e, [from, ctrl, to], e.team.base, 0.052);
  paint(e, { pts: ellipse(to[0], to[1], 0.046, 0.044, 8) }, skinFill, id);
}
