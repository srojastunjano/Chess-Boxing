import { ARENA_HEIGHT, ARENA_WIDTH, PLAYER_RADIUS, firstCoverHit, type Cover, type Vec2 } from "@chess-boxing/types/arena";
import { WEAPONS } from "@chess-boxing/types/weapons";
import { isInOwnBase } from "./GunGameService.js";

/** A server-side projectile in flight. `vel` is in px/s; `traveled` is the distance flown so far, px. */
export interface Projectile {
  id: number;
  ownerId: string;
  weaponTier: number;
  pos: Vec2;
  vel: Vec2;
  traveled: number;
  /** Wall or edge bounces still available. */
  bouncesLeft: number;
}

/** A player a projectile can hit. */
export interface ProjectileTarget {
  id: string;
  pos: Vec2;
  /** The target's base while its spawn protection is active; it is immune inside it. */
  protectedBase?: Vec2;
}

/** Why a projectile stopped moving this step. */
export type ProjectileEnd =
  | { kind: "cover"; cover: Cover }
  | { kind: "player"; targetId: string }
  | { kind: "edge" }
  | { kind: "range" };

/** `projectile` is its state after the step (at the impact point if it ended); `end` is set if it stopped. */
export interface StepResult {
  projectile: Projectile;
  end?: ProjectileEnd;
}

/**
 * Projectiles for one shot. Pellets are spread evenly across the weapon's `spreadRad`,
 * centred on the aim direction; a single pellet flies straight along it. Ids are nextId, nextId + 1, ...
 */
export function spawnProjectiles(
  weaponTier: number,
  origin: Vec2,
  aim: Vec2,
  ownerId: string,
  nextId: number,
): Projectile[] {
  const weapon = WEAPONS[weaponTier]!;
  const len = Math.hypot(aim.x, aim.y);
  if (len === 0 || !weapon.projectileSpeed) return [];
  const pellets = weapon.pellets ?? 1;
  const spread = weapon.spreadRad ?? 0;
  const base = Math.atan2(aim.y, aim.x);
  return Array.from({ length: pellets }, (_, i) => {
    const angle = pellets === 1 ? base : base - spread / 2 + (spread * i) / (pellets - 1);
    return {
      id: nextId + i,
      ownerId,
      weaponTier,
      pos: { ...origin },
      vel: { x: Math.cos(angle) * weapon.projectileSpeed!, y: Math.sin(angle) * weapon.projectileSpeed! },
      traveled: 0,
      bouncesLeft: weapon.bounces ?? 0,
    };
  });
}

/** Distance along the unit `dir` from `origin` at which a circle of `radius` at `center` is first touched, if ever. */
function circleHitDistance(origin: Vec2, dir: Vec2, center: Vec2, radius: number): number | undefined {
  const cx = center.x - origin.x;
  const cy = center.y - origin.y;
  const along = cx * dir.x + cy * dir.y;
  const perpSq = cx * cx + cy * cy - along * along;
  if (perpSq > radius * radius) return undefined;
  const half = Math.sqrt(radius * radius - perpSq);
  if (along + half < 0) return undefined; // circle is behind the origin
  return Math.max(0, along - half);
}

/** Distance along the unit `dir` from `origin` to the arena boundary. */
function edgeDistance(origin: Vec2, dir: Vec2): number {
  const tx = dir.x > 0 ? (ARENA_WIDTH - origin.x) / dir.x : dir.x < 0 ? -origin.x / dir.x : Infinity;
  const ty = dir.y > 0 ? (ARENA_HEIGHT - origin.y) / dir.y : dir.y < 0 ? -origin.y / dir.y : Infinity;
  return Math.max(0, Math.min(tx, ty));
}

const NUDGE = 0.01; // px; moves a bounced projectile off the surface it reflected from
const FACE_EPS = 1e-6; // px; tolerance when deciding which face or edge an impact point is on
const CURVE_SUBSTEP_MS = 10; // curving projectiles are flown as straight segments of at most this long

/**
 * Reflect a projectile that just ended at a wall or the arena edge about the face it hit (both faces at a
 * corner), spend one bounce and nudge it off the surface. Undefined if it cannot bounce off this end.
 */
function bounce(p: Projectile, end: ProjectileEnd): Projectile | undefined {
  let flipX: boolean;
  let flipY: boolean;
  if (end.kind === "cover" && end.cover.kind === "wall") {
    const c = end.cover;
    const dx = Math.min(Math.abs(p.pos.x - c.x), Math.abs(p.pos.x - (c.x + c.w)));
    const dy = Math.min(Math.abs(p.pos.y - c.y), Math.abs(p.pos.y - (c.y + c.h)));
    flipX = dx <= dy + FACE_EPS;
    flipY = dy <= dx + FACE_EPS;
  } else if (end.kind === "edge") {
    flipX = (p.pos.x <= FACE_EPS && p.vel.x < 0) || (p.pos.x >= ARENA_WIDTH - FACE_EPS && p.vel.x > 0);
    flipY = (p.pos.y <= FACE_EPS && p.vel.y < 0) || (p.pos.y >= ARENA_HEIGHT - FACE_EPS && p.vel.y > 0);
  } else {
    return undefined;
  }
  if (!flipX && !flipY) return undefined;
  const vel = { x: flipX ? -p.vel.x : p.vel.x, y: flipY ? -p.vel.y : p.vel.y };
  const pos = {
    x: p.pos.x + (flipX ? Math.sign(vel.x) * NUDGE : 0),
    y: p.pos.y + (flipY ? Math.sign(vel.y) * NUDGE : 0),
  };
  return { ...p, pos, vel, bouncesLeft: p.bouncesLeft - 1 };
}

/**
 * Fly `dist` px along the current heading (plus any bounces) and find the first thing met on each swept
 * leg: intact cover, a target (swept circle of PLAYER_RADIUS; the owner and protected targets inside
 * their base are ignored), the arena edge, or the end of its range. Collisions are solved on the whole leg, not by
 * sampling, so fast projectiles cannot tunnel through thin walls or a player.
 */
function flyStraight(
  p: Projectile,
  dist: number,
  covers: readonly Cover[],
  targets: readonly ProjectileTarget[],
): StepResult {
  const range = WEAPONS[p.weaponTier]!.range;
  const speed = Math.hypot(p.vel.x, p.vel.y);
  let cur = p;
  let left = dist;
  for (;;) {
    const remaining = Math.max(0, range - cur.traveled);
    const reach = Math.min(left, remaining);
    const dir = { x: cur.vel.x / speed, y: cur.vel.y / speed };

    // Earliest hit within reach wins; on a tie the first one considered (cover, edge, then players) wins.
    let best = reach;
    let end: ProjectileEnd | undefined;
    const consider = (t: number | undefined, e: ProjectileEnd): void => {
      if (t === undefined || t > reach || (end && t >= best)) return;
      best = t;
      end = e;
    };

    const cover = firstCoverHit(cur.pos, dir, covers);
    if (cover) consider(cover.t, { kind: "cover", cover: cover.cover });
    consider(edgeDistance(cur.pos, dir), { kind: "edge" });
    for (const target of targets) {
      if (target.id === cur.ownerId || (target.protectedBase && isInOwnBase(target.pos, target.protectedBase))) continue;
      consider(circleHitDistance(cur.pos, dir, target.pos, PLAYER_RADIUS), { kind: "player", targetId: target.id });
    }
    if (!end && left >= remaining) end = { kind: "range" };

    const moved: Projectile = {
      ...cur,
      pos: { x: cur.pos.x + dir.x * best, y: cur.pos.y + dir.y * best },
      traveled: cur.traveled + best,
    };
    left -= best;
    const bounced = end && cur.bouncesLeft > 0 ? bounce(moved, end) : undefined;
    if (!bounced) return { projectile: moved, end };
    cur = bounced;
  }
}

function rotate(p: Projectile, rad: number): Projectile {
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return { ...p, vel: { x: p.vel.x * cos - p.vel.y * sin, y: p.vel.x * sin + p.vel.y * cos } };
}

/**
 * Advance a projectile by dtMs and find the first thing it ends on (see flyStraight). A weapon with
 * `bounces` reflects off walls and the arena edge while it has bounces left, continuing the rest of the
 * step from the impact point; breakable cover always absorbs it. A weapon with `curveRadPerSec` turns at
 * that constant rate at constant speed, flown as straight sub-segments of at most CURVE_SUBSTEP_MS.
 * Pure: `p` is not mutated.
 */
export function stepProjectile(
  p: Projectile,
  dtMs: number,
  covers: readonly Cover[],
  targets: readonly ProjectileTarget[],
): StepResult {
  const speed = Math.hypot(p.vel.x, p.vel.y);
  if (speed === 0) return { projectile: p };
  const turn = WEAPONS[p.weaponTier]!.curveRadPerSec ?? 0;
  const segments = turn ? Math.max(1, Math.ceil(dtMs / CURVE_SUBSTEP_MS)) : 1;
  const segMs = Math.max(0, dtMs) / segments;
  const half = (turn * segMs) / 2000; // each segment flies at the mid-turn heading
  let cur = p;
  for (let i = 0; i < segments; i++) {
    const r = flyStraight(turn ? rotate(cur, half) : cur, (speed * segMs) / 1000, covers, targets);
    if (r.end) return r;
    cur = turn ? rotate(r.projectile, half) : r.projectile;
  }
  return { projectile: cur };
}
