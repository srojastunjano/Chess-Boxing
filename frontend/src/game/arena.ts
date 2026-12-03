import { Actor, Color, Engine, vec } from "excalibur";

export interface Vec2 {
  x: number;
  y: number;
}

/** Mirrors backend PlayerGunState (frontend rootDir cannot import backend). */
export interface PlayerGunState {
  position: Vec2;
  weaponTier: number;
  killCount: number;
  alive: boolean;
}

export const ARENA_WIDTH = 800;
export const ARENA_HEIGHT = 600;
export const SAFE_ZONE = 40;
export const PLAYER_RADIUS = 16;

export const BG_COLOR = Color.fromHex("#9aa0a6");
export const COVER_COLOR = Color.fromHex("#2b2f36");
const P1_COLOR = Color.White;
const P2_COLOR = Color.fromHex("#d94141");

export const P1_SPAWN: Vec2 = { x: SAFE_ZONE, y: ARENA_HEIGHT - SAFE_ZONE };
export const P2_SPAWN: Vec2 = { x: ARENA_WIDTH - SAFE_ZONE, y: SAFE_ZONE };

interface CoverSpec {
  x: number; // center
  y: number;
  w: number;
  h: number;
}

// Half of the layout; the other half is its 180 degree rotation about (400, 300).
const HALF: CoverSpec[] = [
  { x: 150, y: 480, w: 64, h: 96 },
  { x: 260, y: 400, w: 32, h: 64 },
  { x: 120, y: 330, w: 32, h: 32 },
  { x: 230, y: 250, w: 32, h: 64 },
  { x: 330, y: 500, w: 32, h: 32 },
  { x: 340, y: 170, w: 64, h: 96 },
  { x: 180, y: 130, w: 32, h: 32 },
];

/** 14 covers, 180 degree rotationally symmetric. */
export const COVERS: CoverSpec[] = [
  ...HALF,
  ...HALF.map((c) => ({ ...c, x: ARENA_WIDTH - c.x, y: ARENA_HEIGHT - c.y })),
];

export function buildArena(engine: Engine): void {
  for (const c of COVERS) {
    engine.add(
      new Actor({ pos: vec(c.x, c.y), width: c.w, height: c.h, color: COVER_COLOR }),
    );
  }
  engine.add(
    new Actor({
      pos: vec(P1_SPAWN.x, P1_SPAWN.y),
      radius: PLAYER_RADIUS,
      color: P1_COLOR,
    }),
  );
  engine.add(
    new Actor({
      pos: vec(P2_SPAWN.x, P2_SPAWN.y),
      radius: PLAYER_RADIUS,
      color: P2_COLOR,
    }),
  );
}
