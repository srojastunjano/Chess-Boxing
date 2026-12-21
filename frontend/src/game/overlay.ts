import { PALETTE } from "@chess-boxing/types/palette";
import {
  drawBeam,
  drawDamageNumber,
  drawHitSplat,
  drawMuzzleFlash,
  drawProjectile,
  drawSwipe,
  drawTrail,
} from "../art/weapons/draw";
import { PROJ, TRAIL_S } from "../art/weapons/specs";
import {
  capProjectiles,
  effectProgress,
  RING_MS,
  trailPoints,
  type Effect,
  type History,
} from "./effects";
import type { Side } from "./view";

/** A projectile as drawn: its own path in view space (muzzle blend included), kept for the trail. */
export interface Tracked {
  id: number;
  side: Side | null;
  tier: number;
  /** Render clock (ms) when first drawn. */
  bornMs: number;
  /** View-space muzzle the tracer started from; null when the shot was not seen being fired. */
  muzzle: { x: number; y: number } | null;
  /** Direction of travel (view radians). */
  heading: number;
  hist: History;
}

/** Splash ring at the true blast radius: a dashed parchment ring on a 30% orange disc, growing in 120 ms (weapons.md section 4). */
function drawSplashRing(ctx: CanvasRenderingContext2D, radius: number, progress: number): void {
  const grow = Math.min(1, (progress * RING_MS) / 120);
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, radius * (1 - (1 - grow) ** 3), 0, Math.PI * 2);
  ctx.globalAlpha = (1 - progress) * 0.3;
  ctx.fillStyle = PALETTE.blight.moltenOrange;
  ctx.fill();
  ctx.globalAlpha = 1 - progress;
  ctx.setLineDash([6, 5]);
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = PALETTE.parchment;
  ctx.stroke();
  ctx.restore();
}

const ORDER = ["beam", "swipe", "ring", "splat", "flash", "number"] as const;

/**
 * Everything above the characters in view space: projectiles with trails (nothing reads the wall clock; `nowMs` is the
 * scene clock), then the short-lived effects. Reduced motion freezes the spinning and wiggling shapes and halves flashes.
 */
export function drawOverlay(
  ctx: CanvasRenderingContext2D,
  tracked: readonly Tracked[],
  effects: readonly Effect[],
  nowMs: number,
  reduced: boolean,
): void {
  for (const t of capProjectiles(tracked)) {
    const style = PROJ[t.tier];
    if (!style || t.hist.length === 0) continue;
    drawTrail(ctx, trailPoints(t.hist, nowMs, style.trailS ?? TRAIL_S), style.color, style.core * 0.7);
    const [, x, y] = t.hist[t.hist.length - 1]!;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(t.heading);
    drawProjectile(ctx, t.tier, reduced ? 0 : nowMs);
    ctx.restore();
  }
  for (const kind of ORDER) {
    for (const e of effects) {
      if (e.kind !== kind) continue;
      const p = effectProgress(e, nowMs);
      ctx.save();
      ctx.translate(e.x, e.y);
      ctx.rotate(e.rot);
      if (kind === "beam") drawBeam(ctx, e.size, p);
      else if (kind === "swipe") drawSwipe(ctx, e.size, p);
      else if (kind === "ring") drawSplashRing(ctx, e.size, p);
      else if (kind === "splat") drawHitSplat(ctx, e.tier, p);
      else if (kind === "flash") {
        if (reduced) ctx.globalAlpha = 0.5;
        drawMuzzleFlash(ctx, e.tier, p);
      } else drawDamageNumber(ctx, e.tier, p, reduced);
      ctx.restore();
    }
  }
}
