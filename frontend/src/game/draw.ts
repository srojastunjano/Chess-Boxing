import { PALETTE } from "@chess-boxing/types/palette";
import { PLAYER_MAX_HP, WEAPONS, type Piece } from "@chess-boxing/types/weapons";
import { ARENA_CENTER, ARENA_HEIGHT, ARENA_WIDTH, PLAYER_RADIUS, SAFE_ZONE, type Cover } from "./arena";

/** Pure canvas-2D drawing helpers; game/scene.ts wraps them in Excalibur actors. */

export const GROUND_COLOR = "#6b8f47";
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

/** Room around a cover rect so soft edges and shadows are not clipped. */
export const COVER_PAD = 8;

/** Small deterministic PRNG so the ground looks the same on every client. */
function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const GROUND_PATCHES = ["rgba(40,80,30,0.16)", "rgba(40,80,30,0.12)", "rgba(150,130,70,0.14)", "rgba(190,200,110,0.10)"];

/** Grass with soft darker, earthy and lighter patches, with no grid. The two base squares are separate actors (scene.ts) because their look changes. */
export function drawGround(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = GROUND_COLOR;
  ctx.fillRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);

  const rand = mulberry32(1600800);
  for (let i = 0; i < 70; i++) {
    ctx.fillStyle = GROUND_PATCHES[i % GROUND_PATCHES.length]!;
    ctx.beginPath();
    ctx.ellipse(
      rand() * ARENA_WIDTH,
      rand() * ARENA_HEIGHT,
      40 + rand() * 110,
      25 + rand() * 70,
      rand() * Math.PI,
      0,
      Math.PI * 2,
    );
    ctx.fill();
  }
}

/** Top-left corner of each side's base square, in arena px. */
export const BASE_ORIGIN = {
  p1: { x: 0, y: ARENA_HEIGHT - SAFE_ZONE },
  p2: { x: ARENA_WIDTH - SAFE_ZONE, y: 0 },
} as const;

/**
 * Draw one base square into a SAFE_ZONE x SAFE_ZONE canvas. Active while the owner's spawn protection
 * runs; dimmed to a faint outline once it has expired and the base no longer protects anyone.
 */
export function drawBase(ctx: CanvasRenderingContext2D, side: "p1" | "p2", active: boolean): void {
  const inset = 1;
  const size = SAFE_ZONE - inset * 2;
  ctx.setLineDash([5, 4]);
  ctx.lineWidth = 1.5;
  if (active) {
    ctx.fillStyle = side === "p1" ? "rgba(255,255,255,0.28)" : "rgba(217,65,65,0.30)";
    ctx.fillRect(inset, inset, size, size);
    ctx.strokeStyle = "rgba(255,255,255,0.35)";
  } else {
    ctx.strokeStyle = "rgba(255,255,255,0.12)";
  }
  ctx.strokeRect(inset, inset, size, size);
  ctx.setLineDash([]);
}

/** Whole seconds of base shield left (rounded up), or null when there is none to show. */
export function baseShieldSeconds(protectionMs: number | undefined): number | null {
  return protectionMs && protectionMs > 0 ? Math.ceil(protectionMs / 1000) : null;
}

/** Width (px) of the ember glow just outside the blight edge. */
const BLIGHT_GLOW_PX = 90;

/** Ash overlay over everything outside the safe circle of `radius` around the arena centre, with an ember glow and an edge ring. */
export function drawBlight(ctx: CanvasRenderingContext2D, radius: number): void {
  const { x, y } = ARENA_CENTER;
  ctx.clearRect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);

  // The safe circle is cut out of the full-arena rect with the even-odd rule.
  ctx.beginPath();
  ctx.rect(0, 0, ARENA_WIDTH, ARENA_HEIGHT);
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.globalAlpha = 0.5;
  ctx.fillStyle = PALETTE.blight.ashBlack;
  ctx.fill("evenodd");

  const glow = ctx.createRadialGradient(x, y, radius, x, y, radius + BLIGHT_GLOW_PX);
  glow.addColorStop(0, PALETTE.blight.emberRed);
  glow.addColorStop(1, "rgba(200,64,42,0)");
  ctx.globalAlpha = 0.4;
  ctx.fillStyle = glow;
  ctx.fill("evenodd");

  ctx.globalAlpha = 1;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.lineWidth = 6;
  ctx.strokeStyle = PALETTE.blight.emberRed;
  ctx.stroke();
  ctx.lineWidth = 2;
  ctx.strokeStyle = PALETTE.blight.moltenOrange;
  ctx.stroke();
}

function crack(ctx: CanvasRenderingContext2D, x: number, y: number, dx: number, dy: number): void {
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + dx * 0.5, y + dy * 0.3);
  ctx.lineTo(x + dx * 0.4, y + dy * 0.7);
  ctx.lineTo(x + dx, y + dy);
  ctx.stroke();
}

/**
 * Draw one cover into a (w + 2*COVER_PAD) x (h + 2*COVER_PAD) canvas: stone ruin walls, round green
 * tree canopies and rounded grey-brown boulders. Damage shows as a darker tint and cracks.
 */
export function drawCover(ctx: CanvasRenderingContext2D, c: Cover, stage: CoverStage): void {
  const x = COVER_PAD;
  const y = COVER_PAD;
  const { w, h } = c;
  ctx.lineWidth = 2;
  ctx.strokeStyle = "rgba(0,0,0,0.35)";

  if (c.kind === "wall") {
    ctx.fillStyle = "rgba(0,0,0,0.18)";
    ctx.fillRect(x + 3, y + 4, w, h);
    ctx.fillStyle = "#8a8d93";
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 3);
    ctx.fill();
    ctx.stroke();
    // Weathered block lines along the long side.
    ctx.strokeStyle = "rgba(0,0,0,0.22)";
    ctx.lineWidth = 1;
    const horizontal = w >= h;
    for (let p = 30; p < (horizontal ? w : h) - 8; p += 30) {
      ctx.beginPath();
      if (horizontal) {
        ctx.moveTo(x + p, y + 2);
        ctx.lineTo(x + p, y + h - 2);
      } else {
        ctx.moveTo(x + 2, y + p);
        ctx.lineTo(x + w - 2, y + p);
      }
      ctx.stroke();
    }
    return;
  }

  const cx = x + w / 2;
  const cy = y + h / 2;
  const damaged = stage > 0;
  if (c.kind === "tree") {
    const r = Math.min(w, h) / 2;
    ctx.fillStyle = "rgba(0,0,0,0.2)";
    ctx.beginPath();
    ctx.arc(cx + 3, cy + 4, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = damaged ? (stage === 1 ? "#4a7a3a" : "#6d7a3c") : "#2f7d3b";
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = damaged ? "rgba(120,150,70,0.5)" : "rgba(90,170,80,0.55)";
    ctx.beginPath();
    ctx.arc(cx - r * 0.25, cy - r * 0.25, r * 0.55, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = "rgba(0,0,0,0.2)";
    ctx.beginPath();
    ctx.roundRect(x + 3, y + 4, w, h, Math.min(w, h) * 0.4);
    ctx.fill();
    ctx.fillStyle = stage === 0 ? "#7a6f62" : stage === 1 ? "#6a6055" : "#5a5148";
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, Math.min(w, h) * 0.4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "rgba(255,255,255,0.12)";
    ctx.beginPath();
    ctx.ellipse(cx - w * 0.12, cy - h * 0.15, w * 0.25, h * 0.2, -0.4, 0, Math.PI * 2);
    ctx.fill();
  }

  if (damaged) {
    ctx.strokeStyle = "rgba(30,20,10,0.65)";
    ctx.lineWidth = 1.5;
    crack(ctx, x + w * 0.25, y + h * 0.15, w * 0.2, h * 0.4);
    if (stage === 2) {
      crack(ctx, x + w * 0.8, y + h * 0.2, -w * 0.25, h * 0.45);
      crack(ctx, x + w * 0.3, y + h * 0.9, w * 0.4, -h * 0.35);
    }
  }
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
