import { PALETTE } from "@chess-boxing/types/palette";
import { PLAYER_MAX_HP, WEAPONS, type Piece } from "@chess-boxing/types/weapons";
import { drawCharacter, drawShadow } from "../art/drawCharacter";
import { idlePose } from "../art/pose";
import { PLAYER_RADIUS } from "./arena";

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

/** Canvas for a fighter: feet (the collision centre) at (width / 2, feetY); room above for the HP bar, below for shadow and ring. */
export const FIGHTER_SPRITE = { width: 120, height: 130, feetY: 108 } as const;

/** Moving bounce: peak lift (fraction of size) and period (ms); subtle on purpose. */
const MOVE_LIFT = 0.03;
const MOVE_BOUNCE_MS = 260;

export interface Fighter {
  piece: Piece;
  side: "p1" | "p2";
  hp: number;
  isMe: boolean;
  moving: boolean;
  /** Render clock (ms); drives idle breathing, blink and the move bounce. */
  timeMs: number;
}

/** Kit character on a contact shadow (C5) with a small HP bar above; the own player gets a gold ring on the ground. */
export function drawFighter(ctx: CanvasRenderingContext2D, f: Fighter): void {
  const cx = FIGHTER_SPRITE.width / 2;
  const cy = FIGHTER_SPRITE.feetY;
  const idle = idlePose(f.timeMs, f.side === "p1" ? 0 : 1);
  const pose = f.moving
    ? { ...idle, lift: MOVE_LIFT * Math.abs(Math.sin((f.timeMs / MOVE_BOUNCE_MS) * Math.PI)) }
    : idle;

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
  drawCharacter(ctx, f.piece, PALETTE.team[f.side], pose, FIGHTER_SIZE);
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

/** Projectile colour per weapon tier (index into WEAPONS). */
const PROJECTILE_COLORS = [
  "#ffe27a", // Pistol
  "#ffd0a0", // Revolver
  "#ff5fd2", // Boing Blaster
  "#5fe0ff", // Boomerang Gun
  "#ffffff", // Submachine Gun
  "#ffb347", // Pump Shotgun
  "#ffb347", // Double-Barrel Shotgun
  "#c58cff", // Burst Rifle
  "#ff8c5a", // Assault Rifle
  "#ff6b6b", // Marksman Rifle
  "#d9e84c", // Light Machine Gun
  "#7affc8", // Sniper Rifle
  "#ff3b3b", // Laser Gun (hitscan, not normally in flight)
  "#3a3a3a", // Grenade Launcher
  "#ff7a1a", // Bazooka
  "#cccccc", // Knife (melee, never in flight)
];

/** Splash weapons (Grenade Launcher, Bazooka) fire larger rounds than bullets. */
export function projectileStyle(tier: number): { radius: number; color: string } {
  return {
    radius: WEAPONS[tier]?.splashRadius ? 8 : 3.5,
    color: PROJECTILE_COLORS[tier] ?? "#ffffff",
  };
}
