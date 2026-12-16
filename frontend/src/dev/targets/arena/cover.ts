// Cover art: wall / tree / rock, per half, in 4 stages (0 intact, 1 cracked, 2 nearly broken, 3 broken remnant).
// Pure draw code: same inputs, same pixels. Art is drawn with the collision rect's top-left at the origin.
import type { Cover } from "@chess-boxing/types/arena";
import { PALETTE as P } from "@chess-boxing/types/palette";
import { hash } from "../../../art/shapes";
import { css, mix, rgb, type RGB } from "./field";

export type Stage = 0 | 1 | 2 | 3;
/** Transparent margin around the rect for outlines and shadows; the top margin also holds the canopy overhang (max 12). */
export const PAD = 24;
const LW = 1.5; // about half the character outline weight (README 7)

const c = (hex: string, to?: string, t = 0): RGB => (to ? mix(rgb(hex), rgb(to), t) : rgb(hex));
const STONE = c(P.blight.charredGray, P.parchment, 0.5);
const STONE_SH = c(P.blight.charredGray, P.ink, 0.15);
const STONE_HI = c(P.blight.charredGray, P.parchment, 0.7);
const MOSS = c(P.earth.moss, P.earth.leafOlive, 0.2);
const LEAF = c(P.earth.moss, P.earth.leafOlive, 0.35);
const SNAG = c(P.blight.charredGray, P.ink, 0.05);
const OBSIDIAN = c(P.blight.charredGray, P.blight.ashBlack, 0.1);
const MOSSY = mix(STONE, rgb(P.earth.moss), 0.2);
const INK = css(rgb(P.ink));
const EMBER = css(rgb(P.blight.moltenOrange), 0.9);

type Ctx = CanvasRenderingContext2D;
type Rand = (k: number) => number;
type Pt = [number, number];

/** Smooth wobbled blob through `n` points on an ellipse. */
function blob(ctx: Ctx, cx: number, cy: number, rx: number, ry: number, r: Rand, wob: number, n = 9): void {
  const pts = Array.from({ length: n }, (_, i): Pt => {
    const a = (i / n) * Math.PI * 2;
    const k = 1 + wob * r(i);
    return [cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k];
  });
  ctx.beginPath();
  pts.forEach((p, i) => {
    const q = pts[(i + 1) % n]!;
    const o = pts[(i + n - 1) % n]!;
    if (i === 0) ctx.moveTo((o[0] + p[0]) / 2, (o[1] + p[1]) / 2);
    ctx.quadraticCurveTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2);
  });
  ctx.closePath();
}

function poly(ctx: Ctx, pts: Pt[]): void {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
}

function fillInk(ctx: Ctx, fill: RGB): void {
  ctx.fillStyle = css(fill);
  ctx.fill();
  ctx.lineWidth = LW;
  ctx.strokeStyle = INK;
  ctx.stroke();
}

function crack(ctx: Ctx, [x0, y0, x1, y1]: number[], r: Rand, k: number, color: string): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(x0!, y0!);
  for (let i = 1; i <= 3; i++) {
    const t = i / 3;
    ctx.lineTo(x0! + (x1! - x0!) * t - (y1! - y0!) * 0.12 * r(k + i), y0! + (y1! - y0!) * t + (x1! - x0!) * 0.12 * r(k + i));
  }
  ctx.stroke();
}

/** Flat ground shadow, offset down-right (key light top-left); `len` stretches it for the long-shadow gun phase. */
function shadow(ctx: Ctx, cx: number, cy: number, rx: number, ry: number, len: number): void {
  ctx.fillStyle = css(rgb(P.ink), 0.11);
  for (const g of [1, 0.8, 0.6]) {
    ctx.beginPath();
    ctx.ellipse(cx + 5 * len * g, cy + 2 * g, (rx + 4 * len) * g, ry * g, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function wall(ctx: Ctx, w: number, h: number, r: Rand, blight: boolean, len: number): void {
  ctx.fillStyle = css(rgb(P.ink), 0.2);
  for (const g of [1, 0.6]) ctx.fillRect(4 * len * g, 3.6 * len * g, w, h);
  const [a, b, d, e] = [1, 2, 3, 4].map((k) => 2 + Math.abs(r(k)) * 5) as [number, number, number, number];
  poly(ctx, [[a, 0], [w - b, 0], [w, b], [w, h - d], [w - d, h], [e, h], [0, h - e], [0, a]]);
  fillInk(ctx, STONE);
  ctx.save();
  ctx.clip();
  ctx.fillStyle = css(STONE_SH); // 3/4 view: a darker 8 px front face under the top face
  ctx.fillRect(0, h - 8, w, 8);
  ctx.fillStyle = css(STONE_HI, 0.8);
  ctx.fillRect(0, 0, w, 2.5);
  ctx.fillRect(0, 0, 2.5, h);
  const horizontal = w >= h;
  const span = horizontal ? w : h - 8;
  ctx.strokeStyle = css(rgb(P.ink), 0.4);
  ctx.lineWidth = 1;
  // block joints and dabs (moss on the earthy side, soot on the dark side) along the long axis
  for (let p = 24 + 12 * r(9), i = 0; p < span; p += 28 + 14 * Math.abs(r(10 + i++))) {
    ctx.beginPath();
    ctx.moveTo(horizontal ? p : 0, horizontal ? 0 : p);
    ctx.lineTo(horizontal ? p : w, horizontal ? h : p);
    ctx.stroke();
    ctx.fillStyle = blight ? css(rgb(P.blight.ashBlack), 0.3) : css(MOSS, 0.85);
    ctx.beginPath();
    ctx.ellipse(horizontal ? p - 14 : w / 2, horizontal ? 4 : p - 14, horizontal ? 9 : 7, 4, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// canopy lumps: [dx, dy, radius] relative to half the cover width
const LUMPS = [[0, -0.15, 0.62], [-0.38, 0.05, 0.42], [0.38, 0.07, 0.42], [0.02, 0.2, 0.4], [0, -0.55, 0.3]] as const;
const LUMPS_2 = [[0.18, -0.2, 0.4], [-0.32, 0.14, 0.26]] as const;

function livingTree(ctx: Ctx, w: number, h: number, st: Stage, r: Rand, len: number): void {
  const cx = w / 2;
  const base = h - 4;
  const R = w / 2;
  const cy = h * 0.34;
  shadow(ctx, cx, base, R * 0.9, h * 0.14, len);
  const wood = c(P.wood);
  if (st === 3) {
    poly(ctx, [[cx - 8, base], [cx - 7, base - 8], [cx + 7, base - 8], [cx + 8, base]]);
    fillInk(ctx, wood); // stump with rings
    ctx.beginPath();
    ctx.ellipse(cx, base - 8, 7, 3.5, 0, 0, Math.PI * 2);
    fillInk(ctx, c(P.wood, P.parchment, 0.25));
  } else {
    poly(ctx, [[cx - 5, base - 26], [cx + 5, base - 26], [cx + 8, base], [cx - 8, base]]);
    fillInk(ctx, wood);
    ctx.fillStyle = css(c(P.woodShade));
    ctx.fillRect(cx + 1, base - 26, 4, 26);
    const lumps = st === 0 ? LUMPS : st === 1 ? LUMPS.slice(0, 4) : LUMPS_2;
    const k = [1, 0.92, 0.7][st]!;
    const tone = [LEAF, mix(LEAF, rgb(P.earth.leafOlive), 0.45), mix(LEAF, rgb(P.earth.hayGold), 0.45)][st]!;
    ctx.strokeStyle = css(c(P.woodShade));
    ctx.lineWidth = 3;
    for (const [dx, dy] of LUMPS) {
      ctx.beginPath();
      ctx.moveTo(cx, base - 24);
      ctx.lineTo(cx + dx * R * 0.9, cy + dy * R + 4);
      ctx.stroke();
    }
    for (const pass of [LW, 0]) {
      for (const [dx, dy, rr] of lumps) {
        ctx.beginPath();
        ctx.arc(cx + dx * R, cy + dy * R, rr * R * k + pass, 0, Math.PI * 2);
        ctx.fillStyle = pass ? INK : css(tone);
        ctx.fill();
      }
    }
    for (const [dx, dy, rr] of lumps) {
      const [x, y, rad] = [cx + dx * R, cy + dy * R, rr * R * k];
      ctx.save();
      ctx.beginPath();
      ctx.arc(x, y, rad, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = css(c(P.earth.deepForest, P.ink, 0.1)); // shade band: lump minus an up-left copy of itself
      ctx.beginPath();
      ctx.arc(x, y, rad, 0, Math.PI * 2);
      ctx.arc(x - rad * 0.2, y - rad * 0.26, rad * 0.95, 0, Math.PI * 2, true);
      ctx.fill("evenodd");
      ctx.fillStyle = css(c(P.earth.leafOlive), 0.55);
      ctx.beginPath();
      ctx.ellipse(x - rad * 0.35, y - rad * 0.4, rad * 0.28, rad * 0.18, -0.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    if (st) crack(ctx, [cx - 2, base - 26, cx + 2, base - 2], r, 40, css(rgb(P.ink), 0.7));
  }
  for (let i = 0; i < [0, 4, 8, 8][st]!; i++) {
    ctx.fillStyle = css(i % 2 ? c(P.earth.leafOlive) : LEAF, 0.9); // fallen leaves
    ctx.beginPath();
    ctx.ellipse(cx + r(60 + i) * 26, base + 3 + Math.abs(r(80 + i)) * 7, 3.2, 1.7, r(70 + i), 0, Math.PI * 2);
    ctx.fill();
  }
}

function snag(ctx: Ctx, w: number, h: number, st: Stage, r: Rand, len: number): void {
  const cx = w / 2;
  const base = h - 4;
  shadow(ctx, cx, base, w * 0.4, h * 0.12, len);
  ctx.fillStyle = css(rgb(P.blight.ashBlack), 0.55);
  ctx.beginPath();
  ctx.ellipse(cx, base, w * 0.38, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  const top = [20, 26, 38, base - 13][st]!;
  if (st === 3) {
    poly(ctx, [[cx - 9, base], [cx - 7, top + 3], [cx - 2, top + 6], [cx + 3, top], [cx + 8, top + 5], [cx + 9, base]]);
  } else {
    poly(ctx, [[cx - 9, base], [cx - 6, top + 6], [cx - 3, top - 4], [cx + 1, top + 5], [cx + 5, top - 2], [cx + 7, top + 6], [cx + 10, base]]);
  }
  fillInk(ctx, SNAG);
  if (st < 3) {
    ctx.fillStyle = css(rgb(P.blight.ashBlack), 0.6);
    ctx.fillRect(cx + 2, top + 8, 6, base - top - 8);
    // angular dead branches [side, start height, length]; fewer and shorter as the snag breaks
    const branches = [[-1, 0, 0.34], [1, 0.1, 0.4], [-1, 0.45, 0.44], [1, 0.55, 0.3], [0, 0, 0.5]] as const;
    const reach = st === 2 ? 0.45 : 1;
    ctx.lineJoin = "miter";
    for (const [s, f, l] of branches.slice(0, [5, 4, 2][st]!)) {
      let [x, y] = [cx + s * 5, top + 8 + f * (base - top - 20)];
      const pts: Pt[] = [[x, y]];
      for (let i = 0; i < 3; i++) {
        x += (s || 0.3) * (7 + 5 * Math.abs(r(100 + i))) * l * 1.5 * reach;
        y -= (9 + 6 * Math.abs(r(110 + i))) * (0.5 + l) * reach * (i % 2 ? 0.7 : 1.1) * 0.65;
        pts.push([x, y]);
      }
      for (const [lw, col] of [[5.5, INK], [3.2, css(SNAG)]] as const) {
        ctx.strokeStyle = col;
        ctx.lineWidth = lw;
        ctx.beginPath();
        pts.forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)));
        ctx.stroke();
      }
    }
    ctx.lineJoin = "round";
  }
  if (st === 3) crack(ctx, [cx - 1, top + 3, cx + 2, base - 1], r, 120, EMBER);
  else if (st) crack(ctx, [cx - 3, top + 12, cx + 1, base - 6], r, 120, EMBER);
  if (st === 2) crack(ctx, [cx + 4, top + 20, cx - 1, base - 14], r, 130, EMBER);
}

function boulder(ctx: Ctx, w: number, h: number, st: Stage, r: Rand, blight: boolean, len: number): void {
  const cx = w / 2;
  const cy = h * 0.52;
  shadow(ctx, cx, h - 4, w * 0.42, h * 0.1, len);
  const stone = blight ? OBSIDIAN : MOSSY;
  if (st === 3) {
    for (const [dx, dy, s] of [[-0.22, 0.78, 0.17], [0.05, 0.84, 0.13], [0.26, 0.76, 0.1]] as const) {
      const [x, y, rr] = [cx + dx * w, h * dy, s * w];
      if (blight) poly(ctx, [[x - rr, y], [x, y - rr], [x + rr, y + rr * 0.3]]);
      else blob(ctx, x, y, rr, rr * 0.7, r, 0.15, 7);
      fillInk(ctx, stone);
    }
    return;
  }
  const rx = w / 2 - 1.5;
  const ry = h * 0.46;
  if (blight) {
    poly(ctx, Array.from({ length: 8 }, (_, i): Pt => {
      const a = (i / 8) * Math.PI * 2 + 0.3;
      const k = 0.88 + 0.1 * r(i); // faceted, kept inside the rect
      return [cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k];
    }));
  } else {
    blob(ctx, cx, cy, rx, ry, r, 0.07);
  }
  fillInk(ctx, stone);
  ctx.save();
  ctx.clip();
  ctx.fillStyle = css(blight ? rgb(P.blight.ashBlack) : mix(STONE_SH, rgb(P.earth.deepForest), 0.3), 0.7); // shade lower right
  ctx.beginPath();
  ctx.ellipse(cx + rx * 0.3, cy + ry * 0.4, rx * 1.1, ry * 0.85, 0.3, 0, Math.PI * 2);
  ctx.rect(0, 0, w, h);
  ctx.fill("evenodd");
  ctx.fillStyle = css(blight ? c(P.blight.charredGray, P.parchment, 0.12) : STONE_HI, blight ? 0.8 : 0.45); // highlight upper left
  ctx.beginPath();
  ctx.ellipse(cx - rx * 0.35, cy - ry * 0.45, rx * 0.4, ry * 0.25, -0.5, 0, Math.PI * 2);
  ctx.fill();
  if (blight) {
    ctx.strokeStyle = css(rgb(P.blight.moltenOrange), st ? 0.9 : 0.55); // obsidian streaks flare as it breaks
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.moveTo(cx - rx * 0.6 + i * rx * 0.5, cy - ry * 0.8);
      ctx.lineTo(cx - rx * 0.1 + i * rx * 0.5 + 6 * r(30 + i), cy + ry * 0.2);
      ctx.stroke();
    }
  } else {
    ctx.fillStyle = css(MOSS, 0.9); // moss cap
    blob(ctx, cx - rx * 0.1, cy - ry * 0.95, rx * 0.75, ry * 0.4, r, 0.2, 7);
    ctx.fill();
  }
  const col = blight ? EMBER : css(rgb(P.ink), 0.7);
  if (st) crack(ctx, [cx - rx * 0.2, cy - ry * 0.7, cx + rx * 0.1, cy + ry * 0.2], r, 50, col);
  if (st === 2) {
    crack(ctx, [cx + rx * 0.6, cy - ry * 0.4, cx + rx * 0.2, cy + ry * 0.5], r, 60, col);
    crack(ctx, [cx - rx * 0.7, cy + ry * 0.1, cx - rx * 0.1, cy + ry * 0.6], r, 70, col);
    ctx.fillStyle = css(mix(STONE_SH, rgb(P.ink), 0.35), 0.9); // chipped corner exposes the dark core
    poly(ctx, [[cx + rx * 0.55, cy - ry * 0.75], [cx + rx * 0.95, cy - ry * 0.1], [cx + rx * 0.4, cy - ry * 0.25]]);
    ctx.fill();
  }
  ctx.restore();
}

/** Draws one cover with its rect's top-left at the origin. Walls ignore `stage`; `len` scales the shadow length. */
export function drawCover(ctx: Ctx, cover: Cover, stage: Stage, blight: boolean, len = 1): void {
  const r: Rand = (k) => hash(cover.id * 131 + k);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  if (cover.kind === "wall") wall(ctx, cover.w, cover.h, r, blight, len);
  else if (cover.kind === "tree") (blight ? snag : livingTree)(ctx, cover.w, cover.h, stage, r, len);
  else boulder(ctx, cover.w, cover.h, stage, r, blight, len);
}

/** Renders one cover to a canvas with PAD around the rect; blit it at (cover.x - PAD, cover.y - PAD). */
export function renderCover(cover: Cover, stage: Stage, blight: boolean, len = 1): HTMLCanvasElement {
  const cv = document.createElement("canvas");
  cv.width = cover.w + PAD * 2;
  cv.height = cover.h + PAD * 2;
  const ctx = cv.getContext("2d")!;
  ctx.translate(PAD, PAD);
  drawCover(ctx, cover, stage, blight, len);
  return cv;
}
