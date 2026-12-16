// Pure, deterministic weapon sprite drawing: same inputs, same pixels.
import { PALETTE, type TeamId } from "@chess-boxing/types/palette";
import { MATERIALS, SPRITES, type Part } from "./specs";

type Ctx = CanvasRenderingContext2D;
const { ink, parchment } = PALETTE;
const TAU = Math.PI * 2;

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
