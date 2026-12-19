// Mood layer: per-phase grade, tier darkening and the king-tier finale; pure and deterministic, time is passed in.
// All values are Proposals (docs/art/environment.md 5). `drawMood` is the dev target's whole-canvas version; the game
// uses the tint, ambience and vignette helpers below (game/scene.ts).
import { ARENA_HEIGHT as H, ARENA_WIDTH as W } from "@chess-boxing/types/arena";
import { PALETTE as P } from "@chess-boxing/types/palette";
import { hash } from "../shapes";
import { css, mix, rgb, type RGB } from "./field";

export type Phase = "chess" | "gun";

const DUSK: RGB = rgb(P.mood.dusk);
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

// ---- In-game mood: multiply tints for the world and the actors, plus fog, ash and the finale vignette ----

const WHITE: RGB = [255, 255, 255];
const ASH = rgb(P.blight.ashBlack);
const EMBER = rgb(P.blight.emberRed);
const GRADE_ALPHA = 0.2;
const FINALE_ALPHA = 0.3;

/** A multiply tint (a color the graphic is multiplied by) equal to a canvas multiply fill of `color` at `alpha`. */
const multiplyTint = (color: RGB, alpha: number): RGB => mix(WHITE, color, alpha);
const times = (a: RGB, b: RGB): RGB => [a[0] * b[0] / 255, a[1] * b[1] / 255, a[2] * b[2] / 255];

/** 0 below the finale tier, 1 at it; follows the (smoothed) tier so the finale fades in over the last step. */
export const finaleBlend = (tier: number): number => Math.min(1, Math.max(0, tier - (FINALE_TIER - 1)));

/** Moves `current` toward `target` with time constant `tauMs` (frame-rate independent); snaps when `tauMs` is 0. */
export function easeToward(current: number, target: number, dtMs: number, tauMs: number): number {
  if (tauMs <= 0) return target;
  return target + (current - target) * Math.exp(-Math.max(0, dtMs) / tauMs);
}

/**
 * Multiply tints for the gun phase at a (smoothed, fractional) highest tier. The world (ground, cover, fog) takes the
 * dusk grade, the full ashBlack darkening and, in the finale, the ember `overlay` approximated per channel as a
 * multiply (dark ground reacts the same way). Characters, projectiles and VFX take half the grade and half the
 * darkening and none of the finale tint (README 6, E6), so team colors survive the climax.
 */
export function moodTints(tier: number): { world: RGB; actors: RGB } {
  const d = tierDarken(tier);
  const f = finaleBlend(tier) * FINALE_ALPHA;
  const finale = EMBER.map((s) => Math.min(255, 255 * (1 - f + (2 * f * s) / 255))) as RGB;
  return {
    world: times(times(multiplyTint(DUSK, GRADE_ALPHA), multiplyTint(ASH, d)), finale),
    actors: times(multiplyTint(DUSK, GRADE_ALPHA / 2), multiplyTint(ASH, d / 2)),
  };
}

/** Finale vignette opacity: 0.25 to 0.45 on a 1 Hz sine, faded in with the finale; a calm midpoint when reduced. */
export function vignetteAlpha(finale: number, tSec: number, reduced: boolean): number {
  const pulse = reduced ? 0.5 : 0.5 + 0.5 * Math.sin(tSec * Math.PI * 2);
  return finale * (0.25 + 0.2 * pulse);
}

export const FOG_COUNT = 9;
export const ASH_COUNT = 60;
const FOG_ALPHA = 0.1;
const ASH_SPEED = { x: -26, y: 34 }; // px/s, down-left on screen

export interface Fog { x: number; y: number; rx: number; ry: number; alpha: number }
export interface Fleck { x: number; y: number; r: number; alpha: number }

/** Low fog ellipses in world coordinates: wide, flat and slowly swaying; the caller maps them to view space. */
export function fogAt(i: number, tSec: number): Fog {
  const u = (k: number) => (hash(i * 4 + k + 101) + 1) / 2;
  return {
    x: W * (0.05 + 0.9 * u(0)) + 40 * Math.sin(tSec * 0.12 + u(3) * 6.3),
    y: H * (0.1 + 0.8 * u(1)),
    rx: 150 + 120 * u(2),
    ry: 28 + 22 * u(3),
    alpha: FOG_ALPHA,
  };
}

/** Ash fleck `i` in view space at `tSec`: falls down-left and wraps around the arena; positions are screen-space. */
export function ashAt(i: number, tSec: number): Fleck {
  const u = (k: number) => (hash(i * 4 + k + 701) + 1) / 2;
  const speed = 0.6 + 0.8 * u(2);
  const wrap = (v: number, size: number) => ((v % size) + size) % size;
  return {
    x: wrap(u(0) * W + ASH_SPEED.x * speed * tSec, W),
    y: wrap(u(1) * H + ASH_SPEED.y * speed * tSec, H),
    r: 1 + 1.6 * u(3),
    alpha: 0.35 + 0.4 * u(2),
  };
}

/** Fog bands at ground level; `toView` maps a world point to where it is drawn (worldToView for the player's side). */
export function drawFog(ctx: CanvasRenderingContext2D, tSec: number, toView: (p: { x: number; y: number }) => { x: number; y: number }): void {
  const light = mix(DUSK, WHITE, 0.55);
  for (let i = 0; i < FOG_COUNT; i++) {
    const f = fogAt(i, tSec);
    const c = toView(f);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, f.rx);
    g.addColorStop(0, css(light, f.alpha));
    g.addColorStop(1, css(light, 0));
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.scale(1, f.ry / f.rx);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, f.rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

/** Drifting ash flecks, ember-lit; `amount` 0..1 scales how many are drawn and their opacity (finale fade-in). */
export function drawAsh(ctx: CanvasRenderingContext2D, tSec: number, amount: number): void {
  const n = Math.ceil(ASH_COUNT * amount);
  for (let i = 0; i < n; i++) {
    const a = ashAt(i, tSec);
    ctx.fillStyle = css(i % 5 === 0 ? rgb(P.blight.moltenOrange) : rgb(P.blight.charredGray), a.alpha * amount);
    ctx.beginPath();
    ctx.arc(a.x, a.y, a.r, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Ember vignette over the whole screen (not rotated with the p2 view: it is symmetric and screen-space). */
export function drawFinaleVignette(ctx: CanvasRenderingContext2D, alpha: number): void {
  vignette(ctx, EMBER, alpha);
}
