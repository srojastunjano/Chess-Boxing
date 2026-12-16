// Pure, DOM-free math for the arena mock: color helpers, seeded value noise and the antisymmetric vitality field.
import { ARENA_HEIGHT as H, ARENA_WIDTH as W } from "@chess-boxing/types/arena";
import { PALETTE as P } from "@chess-boxing/types/palette";
import { hash } from "../../../art/shapes";

export type RGB = [number, number, number];

export const rgb = (hex: string): RGB => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as RGB;
export const mix = (a: RGB, b: RGB, t: number): RGB => [0, 1, 2].map((i) => a[i]! + (b[i]! - a[i]!) * t) as RGB;
export const css = (c: RGB, a = 1): string => `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${a})`;

/** Smooth 2D value noise in 0..1, deterministic per seed. */
export function makeNoise(seed: number): (x: number, y: number) => number {
  const lat = (i: number, j: number) => (hash(Math.imul(i, 7919) + Math.imul(j, 104729) + seed * 31) + 1) / 2;
  return (x, y) => {
    const i = Math.floor(x);
    const j = Math.floor(y);
    const fx = x - i;
    const fy = y - j;
    const u = fx * fx * (3 - 2 * fx);
    const v = fy * fy * (3 - 2 * fy);
    const top = lat(i, j) + (lat(i + 1, j) - lat(i, j)) * u;
    const bot = lat(i, j + 1) + (lat(i + 1, j + 1) - lat(i, j + 1)) * u;
    return top + (bot - top) * v;
  };
}

/**
 * Vitality in (-1, 1): positive where the earthy half holds, negative in the blight half.
 * Exactly antisymmetric under 180 degree rotation: v(x, y) = -v(W - x, H - y).
 */
export function makeVitality(seed: number, warp = 180, amp = 0.7, sharp = 3): (x: number, y: number) => number {
  const n = makeNoise(seed);
  const g = (x: number, y: number): number => {
    const xx = x + warp * 2 * (n(x * 0.0022, y * 0.0022) - 0.5);
    const yy = y + warp * 2 * (n(x * 0.0022 + 31.7, y * 0.0022 + 11.3) - 0.5);
    let s = 0;
    let a = 1;
    let f = 0.0035;
    let norm = 0;
    for (let o = 0; o < 4; o++, a *= 0.5, f *= 2.1) {
      s += a * (n(xx * f + 7.1, yy * f + 3.9) - 0.5);
      norm += a;
    }
    return (s / norm) * 2.6;
  };
  // base runs +1 at the P1 base (bottom-left) to -1 at the P2 base (top-right)
  return (x, y) => Math.tanh((y / H - x / W + amp * (g(x, y) - g(W - x, H - y))) * sharp);
}

const gray = (c: RGB, k: number): RGB => mix(c, Array(3).fill(0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) as RGB, k);
/** Ground tones stay in the ground value band (README 6): hay is dimmed with soil, greens darkened and desaturated about 30%. */
const lowKey = (c: RGB): RGB => gray(c, 0.3);

const RAMP: [number, RGB][] = [
  [1, mix(rgb(P.earth.deepForest), rgb(P.earth.moss), 0.25)],
  [0.62, lowKey(mix(rgb(P.earth.moss), rgb(P.earth.deepForest), 0.3))],
  [0.34, lowKey(mix(mix(rgb(P.earth.leafOlive), rgb(P.earth.moss), 0.3), rgb(P.earth.deepForest), 0.3))],
  [0.14, lowKey(mix(rgb(P.earth.hayGold), rgb(P.earth.soilBrown), 0.7))],
  [0.02, rgb(P.earth.soilBrown)],
  [-0.12, rgb(P.blight.charredGray)],
  [-0.55, mix(rgb(P.blight.charredGray), rgb(P.blight.ashBlack), 0.5)],
  [-1, rgb(P.blight.ashBlack)],
];

/** Ground color along the vitality ramp: deep forest, moss, olive, dry hay, soil, char, ash. */
export function rampColor(s: number): RGB {
  if (s >= 1) return RAMP[0]![1];
  for (let k = 0; k < RAMP.length - 1; k++) {
    const [s0, c0] = RAMP[k]!;
    const [s1, c1] = RAMP[k + 1]!;
    if (s <= s0 && s >= s1) return mix(c0, c1, (s0 - s) / (s0 - s1));
  }
  return RAMP[RAMP.length - 1]![1];
}
