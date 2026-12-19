import { WEAPONS } from "@chess-boxing/types/weapons";
import type { ProjectileState } from "../../../types/index";
import { hitPose, type Pose } from "../art/pose";
import { hash } from "../art/shapes";
import { FRAME_MS, juice } from "../art/weapons/specs";
import { ARENA_HEIGHT, ARENA_WIDTH, PLAYER_RADIUS, firstCoverHit, type PlayerGunState, type Rect, type Vec2 } from "./arena";
import type { Side } from "./view";

/**
 * Client-side effects, derived only from consecutive server snapshots (no protocol change): a new projectile id is a
 * shot, an HP drop is a hit, a vanished projectile is an impact. Pure and deterministic; scene.ts owns the clock and drawing.
 */

export interface Snapshot {
  p1: PlayerGunState;
  p2: PlayerGunState;
  projectiles: readonly ProjectileState[];
}

export type FxEvent =
  /** `side` fired weapon `tier`. `dir` is the world aim when known (first projectiles seen, else toward the victim); `target` is the victim's position for a hit. */
  | { type: "shot"; side: Side; tier: number; dir: Vec2 | null; target: Vec2 | null }
  /** A projectile id seen for the first time, fired by `side`. */
  | { type: "spawn"; id: number; side: Side; tier: number; dir: Vec2 | null }
  /** `victim` lost `damage` HP to `attacker`'s weapon `tier`; `at` is where the victim stood. `splat`: no projectile touched the victim, so the hit draws its own splat. */
  | { type: "hit"; victim: Side; attacker: Side; tier: number; damage: number; killed: boolean; at: Vec2; splat: boolean }
  /** A projectile vanished at `at` (wall, cover, range end or a body); `contact` is the player it touched. */
  | { type: "impact"; tier: number; at: Vec2; contact: Side | null };

const SIDES = ["p1", "p2"] as const;
const other = (s: Side): Side => (s === "p1" ? "p2" : "p1");
const dist = (a: Vec2, b: Vec2): number => Math.hypot(a.x - b.x, a.y - b.y);
/** A projectile that vanishes this close to a player who lost HP in the same snapshot is the one that hit; a state tick moves a fast round up to about 30 px. */
const CONTACT_PX = PLAYER_RADIUS + 40;
/** Shorter than this, the direction from a shooter to a first-seen projectile is noise. */
const MIN_DIR_PX = 8;

const unit = (from: Vec2, to: Vec2): Vec2 | null => {
  const d = dist(from, to);
  return d < MIN_DIR_PX ? null : { x: (to.x - from.x) / d, y: (to.y - from.y) / d };
};

/** Projectiles carry no owner: it is the player holding that tier, preferring one whose ammo just dropped, then the nearest. */
function ownerOf(p: ProjectileState, prev: Snapshot, next: Snapshot, fired: ReadonlySet<Side>): Side {
  let candidates: Side[] = SIDES.filter((s) => prev[s].weaponTier === p.weaponTier || next[s].weaponTier === p.weaponTier);
  if (candidates.length > 1 && candidates.some((s) => fired.has(s))) candidates = candidates.filter((s) => fired.has(s));
  if (candidates.length === 0) candidates = [...SIDES];
  return candidates.reduce((best, s) => (dist(p, next[s].position) < dist(p, next[best].position) ? s : best));
}

export function diffState(prev: Snapshot, next: Snapshot): FxEvent[] {
  const prevIds = new Set(prev.projectiles.map((p) => p.id));
  const nextIds = new Set(next.projectiles.map((p) => p.id));
  const born = next.projectiles.filter((p) => !prevIds.has(p.id));
  const gone = prev.projectiles.filter((p) => !nextIds.has(p.id));

  // Ammo dropping while the weapon stayed the same is a fired round (the knife has no ammo: null).
  const fired = new Set<Side>();
  for (const s of SIDES) {
    const before = prev[s].ammo;
    const after = next[s].ammo;
    if (prev[s].weaponTier === next[s].weaponTier && before !== null && after !== null && after < before) fired.add(s);
  }

  const hits: Extract<FxEvent, { type: "hit" }>[] = [];
  const contacts = new Map<number, Side>();
  for (const victim of SIDES) {
    const attacker = other(victim);
    const before = prev[victim];
    // A kill respawns the victim at full HP in the same tick, so the lost HP is whatever they had.
    const killed = next[attacker].killCount > prev[attacker].killCount || (before.alive && !next[victim].alive);
    const damage = killed ? before.hp : before.hp - next[victim].hp;
    if (!(damage > 0)) continue;
    const tier = prev[attacker].weaponTier;
    let touched = false;
    for (const p of gone) {
      if (p.weaponTier !== tier || dist(p, before.position) > CONTACT_PX) continue;
      contacts.set(p.id, victim);
      touched = true;
    }
    hits.push({ type: "hit", victim, attacker, tier, damage, killed, at: { ...before.position }, splat: !touched });
  }

  const spawns = born.map((p) => {
    const side = ownerOf(p, prev, next, fired);
    return { type: "spawn" as const, id: p.id, side, tier: p.weaponTier, dir: unit(next[side].position, p) };
  });

  // Hitscan and melee leave no projectile, and a killing blow refills ammo, so those shooters come from their hit.
  const shooters = new Set<Side>(fired);
  for (const h of hits) if (WEAPONS[h.tier]?.kind !== "projectile") shooters.add(h.attacker);
  const shots: FxEvent[] = [];
  for (const side of SIDES) {
    if (!shooters.has(side)) continue;
    const hit = hits.find((h) => h.attacker === side);
    const sum = spawns.filter((s) => s.side === side && s.dir).reduce((a, s) => ({ x: a.x + s.dir!.x, y: a.y + s.dir!.y }), { x: 0, y: 0 });
    const len = Math.hypot(sum.x, sum.y);
    const dir = len > 0 ? { x: sum.x / len, y: sum.y / len } : hit ? unit(next[side].position, hit.at) : null;
    shots.push({ type: "shot", side, tier: prev[side].weaponTier, dir, target: hit ? hit.at : null });
  }

  const impacts = gone.map((p) => ({
    type: "impact" as const,
    tier: p.weaponTier,
    at: { x: p.x, y: p.y },
    contact: contacts.get(p.id) ?? null,
  }));
  return [...shots, ...spawns, ...hits, ...impacts];
}

// ---- Effect lifetimes and caps (weapons.md section 7) ----

export type EffectKind = "flash" | "splat" | "number" | "ring" | "beam" | "swipe";

/** One short-lived overlay drawing at (x, y) in view space. `size`: beam length, ring radius or swipe range; `key` merges numbers per victim. */
export interface Effect {
  kind: EffectKind;
  startMs: number;
  durMs: number;
  x: number;
  y: number;
  rot: number;
  tier: number;
  size: number;
  key: string;
}

export const EFFECT_CAPS: Record<EffectKind, number> = { flash: 8, splat: 16, number: 6, ring: 4, beam: 2, swipe: 2 };
export const SPLAT_MS = 260;
export const NUMBER_MS = 700;
export const NUMBER_REDUCED_MS = 400;
export const NUMBER_MERGE_MS = 250;
export const RING_MS = 500;
/** Victim squash length (the kit's hitPose runs over this). */
export const HIT_MS = 400;
export const MAX_PROJECTILES_PER_PLAYER = 12;
export const MAX_PROJECTILES = 40;

/** Muzzle flash length: `frames` from the weapon's damage; halved with reduced motion. */
export const flashMs = (tier: number, reduced: boolean): number =>
  juice(WEAPONS[tier]?.damage ?? 0).frames * FRAME_MS * (reduced ? 0.5 : 1);

/** Adds `e`, dropping the oldest effect of its kind beyond the cap. A damage number that follows another on the same victim within 250 ms is merged away. */
export function addEffect(list: Effect[], e: Effect): void {
  if (e.kind === "number" && list.some((o) => o.kind === "number" && o.key === e.key && e.startMs - o.startMs < NUMBER_MERGE_MS)) return;
  list.push(e);
  let count = list.reduce((n, o) => n + (o.kind === e.kind ? 1 : 0), 0);
  while (count > EFFECT_CAPS[e.kind]) {
    list.splice(list.findIndex((o) => o.kind === e.kind), 1);
    count--;
  }
}

export function pruneEffects(list: Effect[], nowMs: number): void {
  for (let i = list.length - 1; i >= 0; i--) if (nowMs - list[i]!.startMs >= list[i]!.durMs) list.splice(i, 1);
}

export const effectProgress = (e: Effect, nowMs: number): number => Math.min(1, Math.max(0, (nowMs - e.startMs) / e.durMs));

// ---- Projectile visuals ----

/** W7: a tracer is drawn from the gun muzzle and slides onto its true (server) position over this long. Visual only. */
export const MUZZLE_BLEND_MS = 80;

export function muzzleBlend(muzzle: Vec2 | null, target: Vec2, ageMs: number): Vec2 {
  if (!muzzle) return target;
  const k = Math.min(1, Math.max(0, ageMs / MUZZLE_BLEND_MS));
  return { x: muzzle.x + (target.x - muzzle.x) * k, y: muzzle.y + (target.y - muzzle.y) * k };
}

/** Drawn positions over time, oldest first: [timeMs, x, y]. */
export type History = [number, number, number][];
export const TRAIL_POINTS = 9;
const HISTORY_MS = 400;

export function pushHistory(hist: History, nowMs: number, p: Vec2): void {
  hist.push([nowMs, p.x, p.y]);
  while (hist.length > 2 && hist[1]![0] < nowMs - HISTORY_MS) hist.shift();
}

/** Position at `t`, linearly interpolated between samples and held at the ends. */
function sampleAt(hist: History, t: number): [number, number] {
  const first = hist[0]!;
  if (t <= first[0]) return [first[1], first[2]];
  for (let i = 1; i < hist.length; i++) {
    const [t1, x1, y1] = hist[i]!;
    if (t <= t1) {
      const [t0, x0, y0] = hist[i - 1]!;
      const k = t1 === t0 ? 1 : (t - t0) / (t1 - t0);
      return [x0 + (x1 - x0) * k, y0 + (y1 - y0) * k];
    }
  }
  const last = hist[hist.length - 1]!;
  return [last[1], last[2]];
}

/** Trail polyline, oldest to newest, sampling the last `trailS` seconds of the drawn path (so curves and bounces trail correctly). */
export function trailPoints(hist: History, nowMs: number, trailS: number): [number, number][] {
  return Array.from({ length: TRAIL_POINTS }, (_, i) => sampleAt(hist, nowMs - (trailS * 1000 * (TRAIL_POINTS - 1 - i)) / (TRAIL_POINTS - 1)));
}

const HEADING_WINDOW_MS = 30;
const MIN_HEADING_PX = 1;

/** Direction of travel from the recent path; `fallback` while it has not moved. */
export function headingOf(hist: History, nowMs: number, fallback: number): number {
  const [x0, y0] = sampleAt(hist, nowMs - HEADING_WINDOW_MS);
  const last = hist[hist.length - 1]!;
  return Math.hypot(last[1] - x0, last[2] - y0) < MIN_HEADING_PX ? fallback : Math.atan2(last[2] - y0, last[1] - x0);
}

/** Visual cap (W9): at most `perSide` per player and `total` overall; `items` run oldest first and the oldest are dropped. */
export function capProjectiles<T extends { side: Side | null }>(
  items: readonly T[],
  perSide = MAX_PROJECTILES_PER_PLAYER,
  total = MAX_PROJECTILES,
): T[] {
  const counts: Record<Side, number> = { p1: 0, p2: 0 };
  const kept: T[] = [];
  for (let i = items.length - 1; i >= 0 && kept.length < total; i--) {
    const side = items[i]!.side;
    if (side && counts[side] >= perSide) continue;
    if (side) counts[side]++;
    kept.push(items[i]!);
  }
  return kept.reverse();
}

/** Beam length from a shooter: the range, cut short by the arena edge and by intact cover along the unit `dir`. */
export function rayLength(origin: Vec2, dir: Vec2, range: number, covers: readonly Rect[]): number {
  const tx = dir.x > 0 ? (ARENA_WIDTH - origin.x) / dir.x : dir.x < 0 ? -origin.x / dir.x : Infinity;
  const ty = dir.y > 0 ? (ARENA_HEIGHT - origin.y) / dir.y : dir.y < 0 ? -origin.y / dir.y : Infinity;
  return Math.max(0, Math.min(range, tx, ty, firstCoverHit(origin, dir, covers)?.t ?? Infinity));
}

// ---- Screen shake and hit squash (README section 10) ----

export const SHAKE_CAP_PX = 6;
export const SHAKE_CAP_MS = 200;
/** Only explosions this close to the local player shake the screen. */
export const SHAKE_NEAR_PX = 300;

export interface Shake {
  startMs: number;
  amp: number;
  durMs: number;
}

/** Peak amplitude (px) left at `nowMs`: the table value eased out over its duration. */
export function shakeAmplitude(s: Shake | null, nowMs: number): number {
  if (!s) return 0;
  const t = (nowMs - s.startMs) / s.durMs;
  return t < 0 || t >= 1 ? 0 : s.amp * (1 - t) ** 3;
}

/** Starts a shake sized by `damage`. It never stacks: a new hit only takes over when it is stronger than what is left. */
export function startShake(cur: Shake | null, damage: number, nowMs: number): Shake | null {
  const j = juice(damage);
  const amp = Math.min(j.shake, SHAKE_CAP_PX);
  if (amp <= 0 || shakeAmplitude(cur, nowMs) >= amp) return cur;
  return { startMs: nowMs, amp, durMs: Math.min(j.shakeMs, SHAKE_CAP_MS) };
}

/** Camera offset in px for this frame: a new seeded direction every 16 ms frame, never longer than `amp`. 0 with reduced motion. */
export function shakeOffset(s: Shake | null, nowMs: number, reduced: boolean): Vec2 {
  const amp = reduced ? 0 : shakeAmplitude(s, nowMs);
  if (amp === 0) return { x: 0, y: 0 };
  const angle = hash(Math.floor(nowMs / FRAME_MS)) * Math.PI;
  return { x: Math.cos(angle) * amp, y: Math.sin(angle) * amp };
}

/** True when weapon `tier` explodes (splash) within shake range of `me`. */
export function shakesFromExplosion(tier: number, at: Vec2, me: Vec2): boolean {
  return (WEAPONS[tier]?.splashRadius ?? 0) > 0 && dist(at, me) <= SHAKE_NEAR_PX;
}

export type HitFx = Pick<Pose, "squashX" | "squashY" | "lean" | "expression">;

/** The kit's hitPose at `progress` (0..1), its 0.7 squish rescaled to the damage's squash value; halved with reduced motion. */
export function hitSquash(progress: number, damage: number, reduced: boolean): HitFx {
  const p = hitPose(progress);
  const sy = 1 + (p.squashY - 1) * ((1 - juice(damage).squash) / 0.3) * (reduced ? 0.5 : 1);
  return { squashX: 1 / sy, squashY: sy, lean: p.lean, expression: p.expression };
}
