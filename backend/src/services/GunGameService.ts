import type { Player } from "../../../types/index.js";
import {
  ARENA_HEIGHT,
  ARENA_WIDTH,
  BASE_PROTECTION_MS,
  COVERS,
  PLAYER_RADIUS,
  SAFE_ZONE,
  firstCoverHit,
  resolveMove,
  segmentBlocked,
  type Cover,
  type Rect,
  type Vec2,
} from "@chess-boxing/types/arena";

import {
  KNIFE_FACING_HALF_ANGLE_RAD,
  MAX_WEAPON_TIER,
  PLAYER_MAX_HP,
  WEAPONS,
} from "@chess-boxing/types/weapons";

export type { Vec2 };
export { MAX_WEAPON_TIER, WEAPONS };
export type { Piece, Weapon } from "@chess-boxing/types/weapons";

export interface PlayerGunState {
  position: Vec2;
  weaponTier: number;
  killCount: number;
  alive: boolean;
  hp: number;
  /** Rounds left in the current weapon's magazine. */
  ammo: number;
  reloading: boolean;
  /** Remaining spawn protection in ms; it only shields the player inside their own base (isInOwnBase). */
  protectionMs: number;
}

/** A timestamped position, used for server-rewind lag compensation. */
export interface PositionSample {
  t: number;
  pos: Vec2;
}

/** Extra data needed to resolve a hitscan shot. */
export interface ShotContext {
  shooterPos: Vec2;
  /** Aim direction (need not be normalized). */
  aim: Vec2;
  /** Target's recent positions, oldest first. If empty, targetPos is used as-is. */
  history?: readonly PositionSample[];
  /** Server time of shot receipt in ms (default Date.now()). */
  now?: number;
  /** The target's base while its spawn protection is active; the target is immune inside it. */
  protectedBase?: Vec2;
}

export const MAX_SPEED = 300; // px/s
const MAX_MOVE_DT_MS = 250; // idle time is not banked as movement budget
export const MAX_REWIND_MS = 200;
export const HISTORY_WINDOW_MS = 1000;

interface Binding {
  state: PlayerGunState;
  base: Vec2;
}
const bindings = new Map<string, Binding>();

export function initializeGame(
  p1BasePos: Vec2,
  p2BasePos: Vec2,
): { p1: PlayerGunState; p2: PlayerGunState } {
  const fresh = (base: Vec2): PlayerGunState => ({
    position: { ...base },
    weaponTier: 0,
    killCount: 0,
    alive: true,
    hp: PLAYER_MAX_HP,
    ammo: WEAPONS[0]!.magazine,
    reloading: false,
    protectionMs: BASE_PROTECTION_MS,
  });
  return { p1: fresh(p1BasePos), p2: fresh(p2BasePos) };
}

/** Associate a player with its gun state and base so respawn/advance can update it. */
export function bindPlayer(player: Player, state: PlayerGunState, base: Vec2): void {
  bindings.set(player.id, { state, base: { ...base } });
}

export function unbindPlayer(player: Player): void {
  bindings.delete(player.id);
}

/** Clamp a requested move to the max speed over dtMs (capped at MAX_MOVE_DT_MS), then to the arena and cover. */
export function validateMove(
  current: Vec2,
  requested: Vec2,
  dtMs: number,
  covers: readonly Rect[] = COVERS,
): Vec2 {
  const maxDist = (MAX_SPEED * Math.min(MAX_MOVE_DT_MS, Math.max(0, dtMs))) / 1000;
  let dx = requested.x - current.x;
  let dy = requested.y - current.y;
  const dist = Math.hypot(dx, dy);
  if (dist > maxDist) {
    const k = dist === 0 ? 0 : maxDist / dist;
    dx *= k;
    dy *= k;
  }
  return resolveMove(current, { x: current.x + dx, y: current.y + dy }, PLAYER_RADIUS, covers);
}

/** True if `pos` is inside the SAFE_ZONE square at the arena corner that contains `base`. */
export function isInOwnBase(pos: Vec2, base: Vec2): boolean {
  const inX = base.x < ARENA_WIDTH / 2 ? pos.x <= SAFE_ZONE : pos.x >= ARENA_WIDTH - SAFE_ZONE;
  const inY = base.y < ARENA_HEIGHT / 2 ? pos.y <= SAFE_ZONE : pos.y >= ARENA_HEIGHT - SAFE_ZONE;
  return inX && inY;
}

/** Interpolated position at time t; clamps to the oldest/newest sample. */
export function positionAt(history: readonly PositionSample[], t: number): Vec2 | undefined {
  if (history.length === 0) return undefined;
  const first = history[0]!;
  if (t <= first.t) return { ...first.pos };
  for (let i = 1; i < history.length; i++) {
    const a = history[i - 1]!;
    const b = history[i]!;
    if (t <= b.t) {
      const span = b.t - a.t;
      const f = span === 0 ? 1 : (t - a.t) / span;
      return { x: a.pos.x + (b.pos.x - a.pos.x) * f, y: a.pos.y + (b.pos.y - a.pos.y) * f };
    }
  }
  return { ...history[history.length - 1]!.pos };
}

/** Instant ray vs circle test. */
export function rayHitsCircle(origin: Vec2, dir: Vec2, center: Vec2, radius: number): boolean {
  const len = Math.hypot(dir.x, dir.y);
  if (len === 0) return false;
  const dx = dir.x / len;
  const dy = dir.y / len;
  const cx = center.x - origin.x;
  const cy = center.y - origin.y;
  const along = cx * dx + cy * dy;
  if (along < 0) return false;
  const perp = Math.abs(cx * dy - cy * dx);
  return perp <= radius;
}

/**
 * Server-rewind hitscan. The target is rewound by its estimated latency
 * (clamped to MAX_REWIND_MS) and the ray is tested against that position; cover blocks it.
 * `coverHit` is the first cover on the ray that stopped the shot or was struck by a miss
 * (within the shooter's weapon range); it is undefined when the shot hits the target.
 */
export function processShot(
  shooter: Player,
  targetLatency: number,
  targetPos: Vec2,
  ctx: ShotContext,
  covers: readonly Cover[] = COVERS,
): { hit: boolean; targetAtShotTime?: Vec2; coverHit?: Cover } {
  const now = ctx.now ?? Date.now();
  const latency = Math.min(MAX_REWIND_MS, Math.max(0, targetLatency));
  const rewound =
    (ctx.history && positionAt(ctx.history, now - latency)) || { ...targetPos };
  const len = Math.hypot(ctx.aim.x, ctx.aim.y);
  if (len === 0) return { hit: false, targetAtShotTime: rewound };
  const dir = { x: ctx.aim.x / len, y: ctx.aim.y / len };
  const first = firstCoverHit(ctx.shooterPos, dir, covers);
  const targetDist = Math.hypot(rewound.x - ctx.shooterPos.x, rewound.y - ctx.shooterPos.y);
  const aimedAtTarget =
    !(ctx.protectedBase && isInOwnBase(rewound, ctx.protectedBase)) &&
    rayHitsCircle(ctx.shooterPos, ctx.aim, rewound, PLAYER_RADIUS);
  if (aimedAtTarget && !(first && first.t < targetDist)) return { hit: true, targetAtShotTime: rewound };
  const coverHit = first && first.t <= WEAPONS[shooter.weaponTier]!.range ? first.cover : undefined;
  return { hit: false, targetAtShotTime: rewound, coverHit };
}

/** Subtract damage from the player's HP (clamped at 0). Returns true if this hit killed them. */
export function applyDamage(state: PlayerGunState, damage: number): boolean {
  state.hp = Math.max(0, state.hp - damage);
  return state.hp === 0;
}

/**
 * Melee test: the target's center is within knife reach (plus player radius), within the facing
 * half-angle of the aim direction, not protected (`protectedBase`: the target's base while its spawn
 * protection is active) and not behind cover.
 */
export function knifeHits(
  attackerPos: Vec2,
  aim: Vec2,
  targetPos: Vec2,
  covers?: readonly Rect[],
  protectedBase?: Vec2,
): boolean {
  const dx = targetPos.x - attackerPos.x;
  const dy = targetPos.y - attackerPos.y;
  const dist = Math.hypot(dx, dy);
  const aimLen = Math.hypot(aim.x, aim.y);
  if (aimLen === 0 || dist > WEAPONS[MAX_WEAPON_TIER]!.range + PLAYER_RADIUS) return false;
  if (dist > 0) {
    const cos = (aim.x * dx + aim.y * dy) / (aimLen * dist);
    if (Math.acos(Math.min(1, Math.max(-1, cos))) > KNIFE_FACING_HALF_ANGLE_RAD) return false;
  }
  return !(protectedBase && isInOwnBase(targetPos, protectedBase)) && !segmentBlocked(attackerPos, targetPos, covers);
}

/** Return the player to their base with full HP and fresh spawn protection; weapon tier and kills persist. */
export function respawnPlayer(player: Player): void {
  const b = bindings.get(player.id);
  if (!b) return;
  b.state.position = { ...b.base };
  b.state.alive = true;
  b.state.hp = PLAYER_MAX_HP;
  b.state.protectionMs = BASE_PROTECTION_MS;
}

/** On kill: +1 kill, next weapon (capped at knife). Winning is decided by isKnifeKill beforehand. */
export function advanceWeapon(player: Player): void {
  player.kills += 1;
  player.weaponTier = Math.min(MAX_WEAPON_TIER, player.weaponTier + 1);
  const b = bindings.get(player.id);
  if (b) {
    b.state.killCount = player.kills;
    b.state.weaponTier = player.weaponTier;
  }
}

/** True if a kill by this player (at current tier) wins the match. */
export function isKnifeKill(player: Player): boolean {
  return player.weaponTier >= MAX_WEAPON_TIER;
}
