// Mood layer: per-phase grade, tier darkening and the king-tier finale. All values are Proposals (docs/art/environment.md 5).
import { ARENA_HEIGHT as H, ARENA_WIDTH as W } from "@chess-boxing/types/arena";
import { PALETTE as P } from "@chess-boxing/types/palette";
import { css, rgb, type RGB } from "../../../art/arena/field";

export type Phase = "chess" | "gun";

/** Proposal token `mood.dusk`: blue-violet dusk, not yet in palette.ts. */
const DUSK: RGB = [74, 78, 128];
export const FINALE_TIER = 16;
const DARKEN: [number, number][] = [[1, 0], [4, 0.06], [8, 0.15], [12, 0.24], [15, 0.3], [16, 0.32]];

/** Opacity of the global ashBlack multiply for the highest tier reached; linear between the README steps. */
export function tierDarken(tier: number): number {
  const t = Math.min(16, Math.max(1, tier));
  const k = Math.max(1, DARKEN.findIndex(([x]) => x >= t));
  const [x0, y0] = DARKEN[k - 1]!;
  const [x1, y1] = DARKEN[k]!;
  return y0 + ((y1 - y0) * (t - x0)) / (x1 - x0);
}

/** Shadow length multiplier: golden-hour chess is short, dusk gun phase is long. */
export const shadowLength = (phase: Phase): number => (phase === "gun" ? 1.8 : 1);

function overlay(ctx: CanvasRenderingContext2D, color: RGB, mode: GlobalCompositeOperation, alpha: number): void {
  ctx.save();
  ctx.globalCompositeOperation = mode;
  ctx.fillStyle = css(color, alpha);
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
}

function vignette(ctx: CanvasRenderingContext2D, color: RGB, alpha: number): void {
  const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.4, W / 2, H / 2, W * 0.6);
  g.addColorStop(0, css(color, 0));
  g.addColorStop(1, css(color, alpha));
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

/** Phase grade, tier darkening and the tier-16 finale, drawn over the whole arena. `t` is seconds. */
export function drawMood(ctx: CanvasRenderingContext2D, phase: Phase, tier: number, t: number): void {
  if (phase === "gun") {
    overlay(ctx, DUSK, "multiply", 0.2);
  } else {
    overlay(ctx, rgb(P.earth.hayGold), "soft-light", 0.25);
    vignette(ctx, rgb(P.earth.soilBrown), 0.15);
  }
  overlay(ctx, rgb(P.blight.ashBlack), "multiply", tierDarken(tier));
  if (phase === "gun" && tier >= FINALE_TIER) {
    overlay(ctx, rgb(P.blight.emberRed), "overlay", 0.3);
    vignette(ctx, rgb(P.blight.emberRed), 0.25 + 0.2 * (0.5 + 0.5 * Math.sin(t * Math.PI * 2))); // about 1 Hz
  }
}
