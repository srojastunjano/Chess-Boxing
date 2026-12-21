import {
  ARENA_HEIGHT,
  ARENA_WIDTH,
  COVER_MAX_HP,
  COVERS,
  P1_SPAWN,
  P2_SPAWN,
  PLAYER_RADIUS,
  SAFE_ZONE,
  firstCoverHit,
  type Cover,
  type Rect,
  type Vec2,
} from "@chess-boxing/types/arena";

export { ARENA_HEIGHT, ARENA_WIDTH, COVER_MAX_HP, COVERS, P1_SPAWN, P2_SPAWN, PLAYER_RADIUS, SAFE_ZONE, firstCoverHit };
export type { Cover, Rect, Vec2 };

/** Mirrors backend PlayerGunState (frontend rootDir cannot import backend). */
export interface PlayerGunState {
  position: Vec2;
  weaponTier: number;
  killCount: number;
  alive: boolean;
  hp: number;
  /** Infinity (the knife) arrives as null over JSON. */
  ammo: number | null;
  reloading: boolean;
}
