import { Actor, Color, Engine, vec } from "excalibur";
import {
  ARENA_HEIGHT,
  ARENA_WIDTH,
  COVERS,
  P1_SPAWN,
  P2_SPAWN,
  PLAYER_RADIUS,
  SAFE_ZONE,
  type Vec2,
} from "@chess-boxing/types/arena";

export { ARENA_HEIGHT, ARENA_WIDTH, COVERS, P1_SPAWN, P2_SPAWN, PLAYER_RADIUS, SAFE_ZONE };
export type { Vec2 };

/** Mirrors backend PlayerGunState (frontend rootDir cannot import backend). */
export interface PlayerGunState {
  position: Vec2;
  weaponTier: number;
  killCount: number;
  alive: boolean;
  hp: number;
  ammo: number;
  reloading: boolean;
}

export const BG_COLOR = Color.fromHex("#9aa0a6");
const COVER_COLORS = {
  wall: Color.fromHex("#6b6f76"),
  tree: Color.fromHex("#2f7d3b"),
  rock: Color.fromHex("#7a6f62"),
} as const;
const P1_COLOR = Color.White;
const P2_COLOR = Color.fromHex("#d94141");

export function buildArena(engine: Engine): void {
  for (const c of COVERS) {
    const pos = vec(c.x + c.w / 2, c.y + c.h / 2);
    const color = COVER_COLORS[c.kind];
    engine.add(
      c.kind === "tree"
        ? new Actor({ pos, radius: Math.min(c.w, c.h) / 2, color })
        : new Actor({ pos, width: c.w, height: c.h, color }),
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
