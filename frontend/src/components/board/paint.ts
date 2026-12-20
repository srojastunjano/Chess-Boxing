// Pure geometry for the painted board: sizing, wobbly squares, brush strokes, corner moss and ash.
import { hash } from "../../art/shapes";

/** Frame thickness as a share of the square (26 px on a 68 px square). */
const FRAME_RATIO = 0.38;
const MIN_SQUARE = 40;
const MAX_SQUARE = 85;
/** Vertical px the clocks and message row take around the board, and page padding. */
const CHROME_PX = 96;
const PAGE_PX = 48;
/** Edge wobble of the squares, in px at most. */
const WOBBLE_PX = 1.5;

export const frameWidth = (sq: number): number => Math.round(sq * FRAME_RATIO);

/** Largest square size that fits the viewport under a HUD of `hud` px, within the spec's 40 to 85 px range. */
export function squareSize(viewportW: number, viewportH: number, hud: number): number {
  const span = 8 + 2 * FRAME_RATIO;
  const fit = Math.min((viewportH - hud - CHROME_PX - PAGE_PX / 2) / span, (viewportW - PAGE_PX) / span);
  return Math.min(MAX_SQUARE, Math.max(MIN_SQUARE, Math.floor(fit)));
}

type Pt = [number, number];
const fmt = (p: Pt): string => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`;

/** Grid vertices and edge control points, shared by neighbouring squares so wobbly edges never leave gaps. */
function wobble(sq: number) {
  const j = Math.min(WOBBLE_PX, sq * 0.022);
  const off = (seed: number): number => hash(seed) * j;
  const vertex = (i: number, k: number): Pt => [i * sq + off(i * 61 + k * 17 + 1), k * sq + off(i * 29 + k * 43 + 2)];
  // horizontal edge from vertex (i, k) to (i + 1, k); vertical edge from (i, k) to (i, k + 1)
  const hCtrl = (i: number, k: number): Pt => [(i + 0.5) * sq + off(i * 13 + k * 71 + 3), k * sq + off(i * 53 + k * 11 + 4)];
  const vCtrl = (i: number, k: number): Pt => [i * sq + off(i * 37 + k * 19 + 5), (k + 0.5) * sq + off(i * 7 + k * 83 + 6)];
  return { vertex, hCtrl, vCtrl, j };
}

export interface SquareArt {
  /** Closed wobbly outline of the square. */
  d: string;
  /** Short brush strokes laid over the fill. */
  strokes: { d: string; width: number; dark: boolean }[];
}

/** The 64 painted squares in display order (row-major from the top-left). */
export function boardArt(sq: number): SquareArt[] {
  const { vertex: v, hCtrl: h, vCtrl: c } = wobble(sq);
  const out: SquareArt[] = [];
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) {
      const d =
        `M${fmt(v(col, row))}Q${fmt(h(col, row))} ${fmt(v(col + 1, row))}` +
        `Q${fmt(c(col + 1, row))} ${fmt(v(col + 1, row + 1))}` +
        `Q${fmt(h(col, row + 1))} ${fmt(v(col, row + 1))}` +
        `Q${fmt(c(col, row))} ${fmt(v(col, row))}Z`;
      const seed = (row * 8 + col) * 101;
      const strokes = Array.from({ length: 3 }, (_, k) => {
        const x = (col + 0.15 + 0.45 * ((hash(seed + k * 5) + 1) / 2)) * sq;
        const y = (row + 0.2 + 0.6 * ((hash(seed + k * 5 + 1) + 1) / 2)) * sq;
        const len = sq * (0.22 + 0.14 * ((hash(seed + k * 5 + 2) + 1) / 2));
        const tilt = hash(seed + k * 5 + 3) * sq * 0.06;
        return {
          d: `M${x.toFixed(1)} ${y.toFixed(1)}q${(len / 2).toFixed(1)} ${(tilt - 2).toFixed(1)} ${len.toFixed(1)} ${tilt.toFixed(1)}`,
          width: sq * 0.05,
          dark: k !== 1,
        };
      });
      out.push({ d, strokes });
    }
  }
  return out;
}

export interface CornerArt {
  /** Blob outline, drawn with the corner at (0, 0) and the board inside the positive quadrant. */
  blob: string;
  /** Moss blades or ember specks. */
  bits: Pt[];
}

/** Corner decoration shape: stays within 1.1 squares along each edge and under 0.9 down the other. */
export function cornerArt(sq: number, kind: "moss" | "ash"): CornerArt {
  const s = sq;
  const w = kind === "moss" ? 0.12 : 0.06;
  const blob =
    `M0 0H${(1.1 * s).toFixed(1)}` +
    `C${(0.85 * s).toFixed(1)} ${(w * s).toFixed(1)} ${(0.6 * s).toFixed(1)} ${(0.16 * s).toFixed(1)} ${(0.42 * s).toFixed(1)} ${(0.36 * s).toFixed(1)}` +
    `C${(0.28 * s).toFixed(1)} ${(0.5 * s).toFixed(1)} ${(0.2 * s).toFixed(1)} ${(0.7 * s).toFixed(1)} 0 ${(0.9 * s).toFixed(1)}Z`;
  const bits: Pt[] =
    kind === "moss"
      ? [[0.2, 0.1], [0.45, 0.07], [0.7, 0.05], [0.1, 0.35], [0.3, 0.24]].map(([x, y]) => [x * s, y * s] as Pt)
      : [[0.15, 0.12], [0.4, 0.1], [0.62, 0.06], [0.1, 0.4], [0.27, 0.27]].map(([x, y]) => [x * s, y * s] as Pt);
  return { blob, bits };
}
