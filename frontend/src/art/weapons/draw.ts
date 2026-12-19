// Pure, deterministic weapon and effect drawing. All progress arguments are 0..1; nothing reads the clock or Math.random.
import { PALETTE, type TeamId } from "@chess-boxing/types/palette";
import { WEAPONS } from "@chess-boxing/types/weapons";
import { hash } from "../shapes";
import { juice, MATERIALS, PROJ, SPRITES, type Part } from "./specs";

type Ctx = CanvasRenderingContext2D;
const { ink, parchment, blight, earth } = PALETTE;
const TAU = Math.PI * 2;
const ease = (x: number) => 1 - (1 - x) ** 3;

/** Natural size of a weapon in px (its longer box side); draw at this size to hold it in a hand. */
export const naturalSize = (index: number): number => Math.max(SPRITES[index].w, SPRITES[index].h);

function trace(ctx: Ctx, { k, n }: Part): void {
  ctx.beginPath();
  if (k === "r") ctx.roundRect(n[0], n[1], n[2], n[3], n[4]);
  else if (k === "c") ctx.arc(n[0], n[1], n[2], 0, TAU);
  else if (k === "p") {
    ctx.moveTo(n[0], n[1]);
    for (let i = 2; i < n.length; i += 2) ctx.lineTo(n[i], n[i + 1]);
    ctx.closePath();
  } else {
    ctx.moveTo(n[1], n[2]);
    for (let i = 3; i < n.length; i += 2) ctx.lineTo(n[i], n[i + 1]);
  }
}

/** Vertical extent of a part, for the shade band. */
function span({ k, n }: Part): [number, number] {
  if (k === "r") return [n[1], n[1] + n[3]];
  if (k === "c") return [n[1] - n[2], n[1] + n[2]];
  const ys = n.filter((_, i) => i % 2);
  return [Math.min(...ys), Math.max(...ys)];
}

function paintPart(ctx: Ctx, part: Part, team: TeamId, lw: number): void {
  const [base, shade] = part.m === "a" ? [PALETTE.team[team].base, PALETTE.team[team].shade] : MATERIALS[part.m];
  ctx.strokeStyle = ink;
  trace(ctx, part);
  if (part.k === "l") {
    ctx.lineWidth = part.n[0] + lw * 1.6;
    ctx.stroke();
    ctx.lineWidth = part.n[0];
    ctx.strokeStyle = base;
    ctx.stroke();
    return;
  }
  ctx.fillStyle = base;
  ctx.fill();
  const [y0, y1] = span(part);
  ctx.save();
  ctx.clip();
  ctx.fillStyle = shade;
  ctx.fillRect(-9, y0 + (y1 - y0) * 0.6, 99, y1 - y0);
  ctx.globalAlpha = 0.3;
  ctx.fillStyle = parchment;
  ctx.fillRect(-9, y0, 99, (y1 - y0) * 0.2);
  ctx.restore();
  ctx.lineWidth = lw;
  ctx.stroke();
}

/**
 * Draws weapon `index` aiming along +x. `size` = px length of the sprite's longer side (use naturalSize() for life size).
 * anchor "grip" puts the grip point at the origin (in a hand); "center" centers the sprite box (sheets, HUD icons).
 */
export function drawWeapon(ctx: Ctx, index: number, size: number, team: TeamId, anchor: "grip" | "center" = "grip"): void {
  const s = SPRITES[index];
  const k = size / naturalSize(index);
  const [ox, oy] = anchor === "grip" ? s.grip : [s.w / 2, s.h / 2];
  ctx.save();
  ctx.scale(k, k);
  ctx.translate(-ox, -oy);
  ctx.lineCap = ctx.lineJoin = "round";
  const lw = Math.max(1.4 / k, naturalSize(index) * 0.045);
  for (const part of s.parts) paintPart(ctx, part, team, lw);
  ctx.restore();
}

/** Polyline trail from oldest to newest point, tapering toward the tail. */
export function drawTrail(ctx: Ctx, pts: [number, number][], color: string, width: number): void {
  ctx.save();
  ctx.lineCap = "round";
  ctx.strokeStyle = color;
  for (let i = 1; i < pts.length; i++) {
    const f = i / (pts.length - 1);
    ctx.globalAlpha = 0.25 + 0.65 * f;
    ctx.lineWidth = Math.max(1.5, width * f);
    ctx.beginPath();
    ctx.moveTo(...pts[i - 1]);
    ctx.lineTo(...pts[i]);
    ctx.stroke();
  }
  ctx.restore();
}

/** Projectile head at the origin travelling along +x. `squash` < 1 flattens it along travel (bounce impact). */
export function drawProjectile(ctx: Ctx, index: number, timeMs: number, squash = 1): void {
  const { shape, core, color } = PROJ[index];
  const rad = core / 2;
  ctx.save();
  ctx.scale(squash, 1 / squash);
  ctx.lineJoin = ctx.lineCap = "round";
  ctx.strokeStyle = ink;
  ctx.fillStyle = color;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  if (shape === "bullet") ctx.ellipse(0, 0, rad * 1.5, rad, 0, 0, TAU);
  else if (shape === "pellet") ctx.arc(0, 0, rad, 0, TAU);
  else if (shape === "ball") {
    ctx.arc(0, 0, rad, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = blight.moltenOrange; // fuse spark flickers
    ctx.beginPath();
    ctx.arc(-rad - 2, hash(Math.floor(timeMs / 50)) * 2, 2 + Math.abs(hash(Math.floor(timeMs / 40))), 0, TAU);
  } else if (shape === "spring") {
    ctx.strokeStyle = ink;
    for (const [w, c] of [[core * 0.6 + 3, ink], [core * 0.6, color]] as const) {
      ctx.lineWidth = w;
      ctx.strokeStyle = c;
      ctx.beginPath();
      for (let i = 0; i <= 16; i++) ctx.lineTo(-rad * 3 + i * rad * 0.4, Math.sin(timeMs / 60 + i * 1.3) * rad * 1.2);
      ctx.stroke();
    }
    ctx.restore();
    return;
  } else if (shape === "boom") {
    ctx.rotate(timeMs * 0.02);
    for (const [w, c] of [[core * 0.75 + 3, ink], [core * 0.75, color]] as const) {
      ctx.lineWidth = w;
      ctx.strokeStyle = c;
      ctx.beginPath();
      ctx.moveTo(-rad * 1.2, -rad * 1.4);
      ctx.lineTo(rad * 0.5, 0);
      ctx.lineTo(-rad * 1.2, rad * 1.4);
      ctx.stroke();
    }
    ctx.restore();
    return;
  } else if (shape === "shell") {
    ctx.roundRect(-rad * 1.1, -rad * 0.6, rad * 1.9, rad * 1.2, rad * 0.5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = parchment; // nose cone
    ctx.beginPath();
    ctx.moveTo(rad * 0.7, -rad * 0.6);
    ctx.lineTo(rad * 1.5, 0);
    ctx.lineTo(rad * 0.7, rad * 0.6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = blight.moltenOrange; // fins
    ctx.beginPath();
    ctx.moveTo(-rad * 1.1, -rad * 0.6);
    ctx.lineTo(-rad * 1.7, -rad * 1.1);
    ctx.lineTo(-rad * 0.6, -rad * 0.6);
    ctx.moveTo(-rad * 1.1, rad * 0.6);
    ctx.lineTo(-rad * 1.7, rad * 1.1);
    ctx.lineTo(-rad * 0.6, rad * 0.6);
  }
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

/** Spiky burst; `spikes` points alternate between radius R and R * inner. */
function burst(ctx: Ctx, x: number, y: number, R: number, spikes: number, inner: number, rot: number): void {
  ctx.beginPath();
  for (let i = 0; i < spikes * 2; i++) {
    const rad = i % 2 ? R * inner : R;
    const a = rot + (i / (spikes * 2)) * TAU;
    ctx.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad);
  }
  ctx.closePath();
}

/** Muzzle flash at the origin pointing +x; size from damage, `frames` from juice(). progress 0..1 over the flash. */
export function drawMuzzleFlash(ctx: Ctx, index: number, progress: number): void {
  const d = WEAPONS[index].damage;
  const R = (6 + 0.3 * Math.min(d, 60)) * (1 - progress * 0.5);
  ctx.save();
  ctx.translate(R * 0.45, 0);
  ctx.scale(1.4, 0.85);
  ctx.lineJoin = "round";
  ctx.strokeStyle = ink;
  ctx.lineWidth = 1.4;
  [[1, blight.moltenOrange], [0.62, earth.hayGold], [0.3, parchment]].forEach(([f, color], i) => {
    burst(ctx, 0, 0, R * (f as number), 4 + juice(d).frames, 0.45, hash(index) * 0.3);
    ctx.fillStyle = color as string;
    ctx.fill();
    if (i === 0) ctx.stroke();
  });
  ctx.restore();
}

/** Ink-and-color hit splat at the origin, growing and fading. Variant (star, puff, zap, slash) comes from PROJ. */
export function drawHitSplat(ctx: Ctx, index: number, progress: number): void {
  const { color, splat } = PROJ[index];
  const R = (7 + 0.4 * Math.min(WEAPONS[index].damage, 60)) * ease(progress);
  ctx.save();
  ctx.globalAlpha = 1 - progress ** 3;
  ctx.lineJoin = ctx.lineCap = "round";
  ctx.strokeStyle = ink;
  ctx.fillStyle = color;
  ctx.lineWidth = 1.6;
  if (splat === "puff") {
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = i % 3 ? parchment : blight.moltenOrange;
      ctx.beginPath();
      ctx.arc(Math.cos(i * 1.7) * R * 0.6, Math.sin(i * 1.7) * R * 0.6, R * (0.35 + 0.1 * (i % 2)), 0, TAU);
      ctx.fill();
      ctx.stroke();
    }
  } else if (splat === "slash") {
    for (const a of [-0.8, 0.8]) {
      ctx.beginPath();
      ctx.moveTo(-Math.cos(a) * R, -Math.sin(a) * R);
      ctx.lineTo(Math.cos(a) * R, Math.sin(a) * R);
      ctx.lineWidth = 6;
      ctx.strokeStyle = ink;
      ctx.stroke();
      ctx.lineWidth = 3;
      ctx.strokeStyle = color;
      ctx.stroke();
    }
  } else {
    burst(ctx, 0, 0, R, splat === "zap" ? 5 : 8, splat === "zap" ? 0.3 : 0.55, hash(index) * 2);
    ctx.fill();
    ctx.stroke();
    for (let i = 0; i < 4; i++) {
      // flung droplets
      const a = hash(index * 7 + i) * Math.PI;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * R * 1.5, Math.sin(a) * R * 1.5, 2, 0, TAU);
      ctx.fill();
    }
  }
  ctx.restore();
}

/** Floating damage number at the origin: pops (overshoot), rises and fades. `still` (reduced motion) skips pop and rise. */
export function drawDamageNumber(ctx: Ctx, index: number, progress: number, still = false): void {
  const d = WEAPONS[index].damage;
  const { number } = juice(d);
  const pop = still || progress > 0.2 ? 1 : 1 + 0.25 * Math.sin((progress / 0.2) * Math.PI);
  ctx.save();
  ctx.translate(0, still ? 0 : -28 * ease(progress));
  ctx.scale(pop, pop);
  ctx.globalAlpha = progress > 0.7 ? 1 - (progress - 0.7) / 0.3 : 1;
  ctx.font = `${number}px "Luckiest Guy", Impact, sans-serif`;
  ctx.textAlign = "center";
  ctx.lineJoin = "round";
  ctx.lineWidth = 4;
  ctx.strokeStyle = ink;
  const text = Number.isFinite(d) ? `-${d}` : "KO!";
  ctx.strokeText(text, 0, 0);
  ctx.fillStyle = d >= 35 ? blight.moltenOrange : earth.hayGold;
  ctx.fillText(text, 0, 0);
  ctx.restore();
}

/** Hitscan beam from the origin along +x, `len` px; progress 0..1 over BEAM_MS (bright, then thins out). */
export function drawBeam(ctx: Ctx, len: number, progress: number): void {
  const w = 7 * (1 - progress);
  ctx.save();
  ctx.lineCap = "round";
  for (const [lw, color] of [[w + 4, ink], [w, blight.moltenOrange], [w * 0.4, parchment]] as const) {
    ctx.lineWidth = lw;
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(len, 0);
    ctx.stroke();
  }
  ctx.restore();
}

/** Knife swipe: an arc of `range` px, sweeping +-60 degrees around +x as progress goes 0..1, then fading. */
export function drawSwipe(ctx: Ctx, range: number, progress: number): void {
  const half = Math.PI / 3;
  const head = -half + 2 * half * Math.min(1, progress * 1.5);
  ctx.save();
  ctx.lineCap = "round";
  ctx.globalAlpha = progress < 0.5 ? 1 : 1 - (progress - 0.5) * 1.6;
  for (const [lw, color] of [[9, ink], [5, parchment]] as const) {
    ctx.lineWidth = lw;
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.arc(0, 0, range, Math.max(-half, head - 1.1), head);
    ctx.stroke();
  }
  ctx.restore();
}

/** Muzzle offset from the grip in px, for weapon `index` drawn at `size` (as in drawWeapon) and aimed `aimRad` (0 = +x). Tracers start here. */
export function muzzlePoint(index: number, size: number, aimRad: number): [number, number] {
  const { grip, muzzle } = SPRITES[index];
  const k = size / naturalSize(index);
  const dx = (muzzle[0] - grip[0]) * k;
  const dy = (muzzle[1] - grip[1]) * k;
  const cos = Math.cos(aimRad);
  const sin = Math.sin(aimRad);
  return [dx * cos - dy * sin, dx * sin + dy * cos];
}
