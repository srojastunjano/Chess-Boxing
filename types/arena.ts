// Shared arena definition and geometry; used by the server (authoritative) and the client (prediction).

export interface Vec2 {
  x: number;
  y: number;
}

/** Axis-aligned rectangle: (x, y) is the top-left corner, w/h the size, in arena pixels. */
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const ARENA_WIDTH = 800;
export const ARENA_HEIGHT = 600;
export const SAFE_ZONE = 40;
export const PLAYER_RADIUS = 16;
export const ARENA_CENTER: Vec2 = { x: ARENA_WIDTH / 2, y: ARENA_HEIGHT / 2 };

export const P1_SPAWN: Vec2 = { x: SAFE_ZONE, y: ARENA_HEIGHT - SAFE_ZONE };
export const P2_SPAWN: Vec2 = { x: ARENA_WIDTH - SAFE_ZONE, y: SAFE_ZONE };

// Half of the layout; the other half is its 180 degree rotation about the arena center.
const HALF: readonly Rect[] = [
  { x: 100, y: 380, w: 120, h: 120 },
  { x: 240, y: 430, w: 60, h: 120 },
  { x: 60, y: 260, w: 100, h: 100 },
  { x: 220, y: 160, w: 80, h: 160 },
  { x: 360, y: 60, w: 140, h: 60 },
  { x: 60, y: 100, w: 100, h: 100 },
];

/** 12 non-overlapping covers, 180 degree rotationally symmetric, ~26% of the arena. */
export const COVERS: readonly Rect[] = [
  ...HALF,
  ...HALF.map((r) => ({ ...r, x: ARENA_WIDTH - r.x - r.w, y: ARENA_HEIGHT - r.y - r.h })),
];

/** True if a circle (center c, radius r) overlaps the rect; merely touching does not count. */
export function circleHitsRect(c: Vec2, r: number, rect: Rect): boolean {
  const nx = Math.min(rect.x + rect.w, Math.max(rect.x, c.x));
  const ny = Math.min(rect.y + rect.h, Math.max(rect.y, c.y));
  return (c.x - nx) ** 2 + (c.y - ny) ** 2 < r * r;
}

function clampToArena(p: Vec2, radius: number): Vec2 {
  return {
    x: Math.min(ARENA_WIDTH - radius, Math.max(radius, p.x)),
    y: Math.min(ARENA_HEIGHT - radius, Math.max(radius, p.y)),
  };
}

const STEP = 4; // px; well below the radius so fast moves cannot tunnel through cover

/**
 * Furthest allowed position when moving a circle from `from` towards `to`: stays inside the
 * arena (with radius margin) and never overlaps cover. Slides along walls on blocked axes.
 */
export function resolveMove(from: Vec2, to: Vec2, radius: number): Vec2 {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / STEP));
  let p = { ...from };
  for (let i = 0; i < steps; i++) {
    const sx = dx / steps;
    const sy = dy / steps;
    const candidates = [
      { x: p.x + sx, y: p.y + sy },
      { x: p.x + sx, y: p.y },
      { x: p.x, y: p.y + sy },
    ].map((c) => clampToArena(c, radius));
    const next = candidates.find((c) => !COVERS.some((r) => circleHitsRect(c, radius, r)));
    if (!next) break;
    p = next;
  }
  return p;
}

/** Distance along the unit-length `dir` from `origin` to the first cover hit (Infinity if none). */
export function coverHitDistance(origin: Vec2, dir: Vec2): number {
  let best = Infinity;
  for (const c of COVERS) {
    let tMin = 0;
    let tMax = Infinity;
    for (const [o, d, lo, hi] of [
      [origin.x, dir.x, c.x, c.x + c.w],
      [origin.y, dir.y, c.y, c.y + c.h],
    ] as const) {
      if (d === 0) {
        if (o < lo || o > hi) tMax = -1;
      } else {
        const t1 = (lo - o) / d;
        const t2 = (hi - o) / d;
        tMin = Math.max(tMin, Math.min(t1, t2));
        tMax = Math.min(tMax, Math.max(t1, t2));
      }
    }
    if (tMin <= tMax) best = Math.min(best, tMin);
  }
  return best;
}

/** True if any cover lies on the straight segment from a to b. */
export function segmentBlocked(a: Vec2, b: Vec2): boolean {
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  if (len === 0) return false;
  return coverHitDistance(a, { x: (b.x - a.x) / len, y: (b.y - a.y) / len }) < len;
}
