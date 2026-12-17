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

export const ARENA_WIDTH = 1280;
export const ARENA_HEIGHT = 640;
export const SAFE_ZONE = 40;
/** How long a (re)spawned player is immune while inside their own base square, in gun-phase ms. */
export const BASE_PROTECTION_MS = 10_000;
export const PLAYER_RADIUS = 16;
export const ARENA_CENTER: Vec2 = { x: ARENA_WIDTH / 2, y: ARENA_HEIGHT / 2 };

/** Gun-phase ms left when the blight (the closing ring that forces a fight) appears. */
export const BLIGHT_START_MS = 45_000;
/** Gun-phase ms left when the blight has fully closed. */
export const BLIGHT_CLOSED_MS = 15_000;
export const BLIGHT_MIN_RADIUS = 300;
/** Radius at which the safe circle just touches the arena corners. */
export const BLIGHT_MAX_RADIUS = Math.hypot(ARENA_WIDTH / 2, ARENA_HEIGHT / 2);
/** HP per second lost by a player outside the safe circle. */
export const BLIGHT_DPS = 10;

/**
 * Radius of the safe circle around ARENA_CENTER with `msLeft` ms left in the gun phase: null before the
 * blight appears, shrinking linearly to BLIGHT_MIN_RADIUS at BLIGHT_CLOSED_MS, then held there.
 * A player is in the blight when their distance from ARENA_CENTER is greater than the radius.
 */
export function blightRadius(msLeft: number): number | null {
  if (msLeft > BLIGHT_START_MS) return null;
  if (msLeft <= BLIGHT_CLOSED_MS) return BLIGHT_MIN_RADIUS;
  const t = (BLIGHT_START_MS - msLeft) / (BLIGHT_START_MS - BLIGHT_CLOSED_MS);
  return BLIGHT_MAX_RADIUS + (BLIGHT_MIN_RADIUS - BLIGHT_MAX_RADIUS) * t;
}

export const P1_SPAWN: Vec2 = { x: SAFE_ZONE, y: ARENA_HEIGHT - SAFE_ZONE };
export const P2_SPAWN: Vec2 = { x: ARENA_WIDTH - SAFE_ZONE, y: SAFE_ZONE };

export type CoverKind = "wall" | "tree" | "rock";

export interface Cover extends Rect {
  /** Stable index into COVERS; used to track cover HP. */
  id: number;
  kind: CoverKind;
}

/** Starting HP of breakable cover; walls (stone ruins) are indestructible. */
export const COVER_MAX_HP: Record<"tree" | "rock", number> = { tree: 40, rock: 80 };

type HalfCover = Omit<Cover, "id">;
const wall = (x: number, y: number, w: number, h: number): HalfCover => ({ x, y, w, h, kind: "wall" });
const tree = (x: number, y: number, w: number, h: number): HalfCover => ({ x, y, w, h, kind: "tree" });
const rock = (x: number, y: number, w: number, h: number): HalfCover => ({ x, y, w, h, kind: "rock" });

// Half of the layout (the P1 side); the other half is its 180 degree rotation about the arena center.
// Sized for a 1v1: little cover, an open center, few freestanding walls (players circle them), and
// mostly breakable cover in the middle so hiding spots and loops are shot away over the match.
const HALF: readonly HalfCover[] = [
  // L-shaped ruin shielding the P1 base from the diagonal; exits north and east
  wall(170, 478, 28, 82),
  wall(170, 450, 120, 28),
  // mid ruin on the blight line (the one freestanding wall per side; Boing Blaster bank shot)
  wall(400, 220, 28, 160),
  // north ruin splitting the top lane from the flank
  wall(330, 90, 150, 28),
  // trees: approach to the center, the neutral corner, the south lane
  tree(470, 300, 56, 56),
  tree(90, 90, 64, 64),
  tree(420, 520, 60, 60),
  // rocks: contested mid cover, the west flank, the south lane
  rock(540, 380, 70, 60),
  rock(220, 260, 90, 80),
  rock(600, 520, 76, 64),
];

export const COVERS: readonly Cover[] = [
  ...HALF,
  ...HALF.map((r) => ({ ...r, x: ARENA_WIDTH - r.x - r.w, y: ARENA_HEIGHT - r.y - r.h })),
].map((c, id) => ({ ...c, id }));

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
export function resolveMove(from: Vec2, to: Vec2, radius: number, covers: readonly Rect[] = COVERS): Vec2 {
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
    const next = candidates.find((c) => !covers.some((r) => circleHitsRect(c, radius, r)));
    if (!next) break;
    p = next;
  }
  return p;
}

/** First cover hit by the ray from `origin` along the unit-length `dir`, with its distance t. */
export function firstCoverHit<C extends Rect>(
  origin: Vec2,
  dir: Vec2,
  covers: readonly C[],
): { t: number; cover: C } | undefined {
  let best: { t: number; cover: C } | undefined;
  for (const c of covers) {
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
    if (tMin <= tMax && (!best || tMin < best.t)) best = { t: tMin, cover: c };
  }
  return best;
}

/** Distance along the unit-length `dir` from `origin` to the first cover hit (Infinity if none). */
export function coverHitDistance(origin: Vec2, dir: Vec2, covers: readonly Rect[] = COVERS): number {
  return firstCoverHit(origin, dir, covers)?.t ?? Infinity;
}

/** True if any cover lies on the straight segment from a to b. */
export function segmentBlocked(a: Vec2, b: Vec2, covers: readonly Rect[] = COVERS): boolean {
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  if (len === 0) return false;
  return coverHitDistance(a, { x: (b.x - a.x) / len, y: (b.y - a.y) / len }, covers) < len;
}
