import { ARENA_HEIGHT, ARENA_WIDTH, PLAYER_RADIUS, firstCoverHit, type Cover, type Vec2 } from "@chess-boxing/types/arena";
import { WEAPONS } from "@chess-boxing/types/weapons";
import { isInSafeZone } from "./GunGameService.js";

/** A server-side projectile in flight. `vel` is in px/s; `traveled` is the distance flown so far, px. */
export interface Projectile {
  id: number;
  ownerId: string;
  weaponTier: number;
  pos: Vec2;
  vel: Vec2;
  traveled: number;
}

/** A player a projectile can hit. */
export interface ProjectileTarget {
  id: string;
  pos: Vec2;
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

/**
 * Advance a projectile by dtMs and find the first thing it meets along the swept segment: intact
 * cover, a target (swept circle of PLAYER_RADIUS; the owner and targets in a safe zone are ignored),
 * the arena edge, or the end of its range. Collisions are solved on the whole segment, not by
 * sampling, so fast projectiles cannot tunnel through thin walls or a player. Pure: `p` is not mutated.
 * Straight-line flight only; bounces and curves will need to split the segment at each change of direction.
 */
export function stepProjectile(
  p: Projectile,
  dtMs: number,
  covers: readonly Cover[],
  targets: readonly ProjectileTarget[],
): StepResult {
  const speed = Math.hypot(p.vel.x, p.vel.y);
  if (speed === 0) return { projectile: p };
  const remaining = Math.max(0, WEAPONS[p.weaponTier]!.range - p.traveled);
  const reach = Math.min(Math.max(0, (speed * dtMs) / 1000), remaining);
  const dir = { x: p.vel.x / speed, y: p.vel.y / speed };

  // Earliest hit within reach wins; on a tie the first one considered (cover, edge, then players) wins.
  let best = reach;
  let end: ProjectileEnd | undefined;
  const consider = (t: number | undefined, e: ProjectileEnd): void => {
    if (t === undefined || t > reach || (end && t >= best)) return;
    best = t;
    end = e;
  };

  const cover = firstCoverHit(p.pos, dir, covers);
  if (cover) consider(cover.t, { kind: "cover", cover: cover.cover });
  consider(edgeDistance(p.pos, dir), { kind: "edge" });
  for (const target of targets) {
    if (target.id === p.ownerId || isInSafeZone(target.pos)) continue;
    consider(circleHitDistance(p.pos, dir, target.pos, PLAYER_RADIUS), { kind: "player", targetId: target.id });
  }
  if (!end && reach >= remaining) end = { kind: "range" };

  return {
    projectile: {
      ...p,
      pos: { x: p.pos.x + dir.x * best, y: p.pos.y + dir.y * best },
      traveled: p.traveled + best,
    },
    end,
  };
}
