import { PALETTE } from "@chess-boxing/types/palette";
import { PLAYER_MAX_HP, type Piece } from "@chess-boxing/types/weapons";
import { drawCharacter, drawShadow } from "../art/drawCharacter";
import { idlePose } from "../art/pose";
import { drawWeapon, naturalSize } from "../art/weapons/draw";
import { PLAYER_RADIUS } from "./arena";
import type { HitFx } from "./effects";
import { gripOffset, isBehind, isFlipped } from "./hold";

/** Pure canvas-2D drawing helpers; game/scene.ts wraps them in Excalibur actors. */

export const PIECE_GLYPH: Record<Piece, string> = {
  pawn: "♟",
  knight: "♞",
  bishop: "♝",
  rook: "♜",
  queen: "♛",
  king: "♚",
};

/** Cover is redrawn in one of three stages as its HP drops: 0 intact, 1 cracked, 2 nearly broken. */
export type CoverStage = 0 | 1 | 2;

export function coverStage(hp: number, maxHp: number): CoverStage {
  const f = hp / maxHp;
  return f > 2 / 3 ? 0 : f > 1 / 3 ? 1 : 2;
}

/** Characters are drawn 70 px tall (K7: pawn about 54, king about 71). */
export const FIGHTER_SIZE = 70;

/** Canvas for a fighter: feet (the collision centre) at (width / 2, feetY); room above for the HP bar, below for shadow, ring and a weapon aimed down. */
export const FIGHTER_SPRITE = { width: 120, height: 150, feetY: 108 } as const;

/** Moving bounce: peak lift (fraction of size) and period (ms); subtle on purpose. */
const MOVE_LIFT = 0.03;
const MOVE_BOUNCE_MS = 260;

export interface Fighter {
  piece: Piece;
  side: "p1" | "p2";
  hp: number;
  isMe: boolean;
  moving: boolean;
  /** Weapon tier held (index into WEAPONS) and the aim in view space (radians, 0 = right, y down). */
  tier: number;
  aim: number;
  /** Hit squash in progress, from effects.hitSquash. */
  hit: HitFx | null;
  /** Render clock (ms); drives idle breathing, blink and the move bounce. */
  timeMs: number;
}

/**
 * Kit character on a contact shadow (C5) holding its weapon (behind the body when aiming up the screen, mirrored when
 * aimed left), with a small HP bar above; the own player gets a gold ring on the ground.
 */
export function drawFighter(ctx: CanvasRenderingContext2D, f: Fighter): void {
  const cx = FIGHTER_SPRITE.width / 2;
  const cy = FIGHTER_SPRITE.feetY;
  const idle = idlePose(f.timeMs, f.side === "p1" ? 0 : 1);
  const walk = f.moving
    ? { ...idle, lift: MOVE_LIFT * Math.abs(Math.sin((f.timeMs / MOVE_BOUNCE_MS) * Math.PI)) }
    : idle;
  const pose = { ...walk, aim: f.aim, ...f.hit };
  // The weapon sits at rest geometry (ignores squash and lean) so the muzzle never shifts (characters.md section 7).
  const holdWeapon = () => {
    const grip = gripOffset(f.piece, f.aim, FIGHTER_SIZE);
    ctx.save();
    ctx.translate(grip.x, grip.y);
    ctx.rotate(f.aim);
    if (isFlipped(f.aim)) ctx.scale(1, -1);
    drawWeapon(ctx, f.tier, naturalSize(f.tier), f.side);
    ctx.restore();
  };

  ctx.save();
  ctx.translate(cx, cy);
  if (f.isMe) {
    ctx.strokeStyle = PALETTE.earth.hayGold;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 0, PLAYER_RADIUS + 3, (PLAYER_RADIUS + 3) * 0.45, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  drawShadow(ctx, FIGHTER_SIZE, pose);
  if (isBehind(f.aim)) holdWeapon();
  drawCharacter(ctx, f.piece, PALETTE.team[f.side], pose, FIGHTER_SIZE);
  if (!isBehind(f.aim)) holdWeapon();
  ctx.restore();

  const barW = 40;
  const barH = 6;
  const bx = cx - barW / 2;
  const by = cy - FIGHTER_SIZE - 20;
  const frac = Math.max(0, Math.min(1, f.hp / PLAYER_MAX_HP));
  ctx.fillStyle = PALETTE.ink;
  ctx.globalAlpha = 0.65;
  ctx.fillRect(bx - 1, by - 1, barW + 2, barH + 2);
  ctx.globalAlpha = 1;
  ctx.fillStyle = frac > 0.5 ? PALETTE.earth.moss : frac > 0.25 ? PALETTE.earth.hayGold : PALETTE.blight.emberRed;
  ctx.fillRect(bx, by, barW * frac, barH);
}
