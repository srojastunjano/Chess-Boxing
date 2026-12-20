import { PLAYER_MAX_HP, WEAPONS, type Piece } from "@chess-boxing/types/weapons";
import { PLAYER_RADIUS } from "./arena";

/** Pure canvas-2D drawing helpers; game/scene.ts wraps them in Excalibur actors. */

export const P1_COLOR = "#ffffff";
export const P2_COLOR = "#d94141";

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

/** Canvas size for a player sprite; the piece is centred, the HP bar sits above it. */
export const PLAYER_SPRITE = { width: 64, height: 72 } as const;

export interface PlayerSprite {
  piece: Piece;
  side: "p1" | "p2";
  hp: number;
  isMe: boolean;
}

/** Chess piece in the side colour on a soft base disc, with an HP bar above. */
export function drawPlayer(ctx: CanvasRenderingContext2D, p: PlayerSprite): void {
  const cx = PLAYER_SPRITE.width / 2;
  const cy = PLAYER_SPRITE.height - 32;

  ctx.fillStyle = "rgba(0,0,0,0.3)";
  ctx.beginPath();
  ctx.arc(cx, cy, PLAYER_RADIUS, 0, Math.PI * 2);
  ctx.fill();
  if (p.isMe) {
    ctx.strokeStyle = "#ffd84a";
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  ctx.font = '34px "Apple Symbols", "Segoe UI Symbol", "DejaVu Sans", serif';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  ctx.lineWidth = 3;
  ctx.strokeStyle = "#111";
  ctx.strokeText(PIECE_GLYPH[p.piece], cx, cy - 1);
  ctx.fillStyle = p.side === "p1" ? P1_COLOR : P2_COLOR;
  ctx.fillText(PIECE_GLYPH[p.piece], cx, cy - 1);

  const barW = 40;
  const barH = 6;
  const bx = cx - barW / 2;
  const by = 4;
  const f = Math.max(0, Math.min(1, p.hp / PLAYER_MAX_HP));
  ctx.fillStyle = "rgba(0,0,0,0.65)";
  ctx.fillRect(bx - 1, by - 1, barW + 2, barH + 2);
  ctx.fillStyle = f > 0.5 ? "#4cd964" : f > 0.25 ? "#f5c542" : "#e5484d";
  ctx.fillRect(bx, by, barW * f, barH);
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
