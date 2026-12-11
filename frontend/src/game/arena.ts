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
}

export const BG_COLOR = Color.fromHex("#9aa0a6");
export const COVER_COLOR = Color.fromHex("#2b2f36");
const P1_COLOR = Color.White;
const P2_COLOR = Color.fromHex("#d94141");

export interface ArenaActors {
  p1: Actor;
  p2: Actor;
}

export function buildArena(engine: Engine): ArenaActors {
  for (const c of COVERS) {
    engine.add(
      new Actor({
        pos: vec(c.x + c.w / 2, c.y + c.h / 2),
        width: c.w,
        height: c.h,
        color: COVER_COLOR,
      }),
    );
  }
  const p1 = new Actor({ pos: vec(P1_SPAWN.x, P1_SPAWN.y), radius: PLAYER_RADIUS, color: P1_COLOR });
  const p2 = new Actor({ pos: vec(P2_SPAWN.x, P2_SPAWN.y), radius: PLAYER_RADIUS, color: P2_COLOR });
  engine.add(p1);
  engine.add(p2);
  return { p1, p2 };
}
