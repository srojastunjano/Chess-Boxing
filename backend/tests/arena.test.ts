import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ARENA_CENTER,
  ARENA_HEIGHT,
  ARENA_WIDTH,
  COVERS,
  COVER_MAX_HP,
  P1_SPAWN,
  P2_SPAWN,
  PLAYER_RADIUS,
  circleHitsRect,
  coverHitDistance,
  firstCoverHit,
  resolveMove,
  segmentBlocked,
  type Cover,
  type Rect,
  type Vec2,
} from "@chess-boxing/types/arena";

const overlaps = (a: Rect, b: Rect): boolean =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const key = (r: Cover): string => `${r.kind},${r.x},${r.y},${r.w},${r.h}`;
const distToRect = (p: Vec2, r: Rect): number =>
  Math.hypot(
    p.x - Math.min(r.x + r.w, Math.max(r.x, p.x)),
    p.y - Math.min(r.y + r.h, Math.max(r.y, p.y)),
  );
const touchesCover = (p: Vec2): boolean => COVERS.some((r) => circleHitsRect(p, PLAYER_RADIUS, r));

test("layout: 1600x800 arena, typed covers with stable ids, no overlaps, 15-30% coverage", () => {
  assert.equal(ARENA_WIDTH, 1600);
  assert.equal(ARENA_HEIGHT, 800);
  assert.ok(COVERS.length >= 20 && COVERS.length <= 36, `${COVERS.length} covers`);
  COVERS.forEach((c, i) => assert.equal(c.id, i));
  for (let i = 0; i < COVERS.length; i++) {
    for (let j = i + 1; j < COVERS.length; j++) {
      assert.equal(overlaps(COVERS[i]!, COVERS[j]!), false, `covers ${i} and ${j} overlap`);
    }
  }
  const covered = COVERS.reduce((sum, r) => sum + r.w * r.h, 0);
  const pct = covered / (ARENA_WIDTH * ARENA_HEIGHT);
  assert.ok(pct >= 0.15 && pct <= 0.3, `coverage ${pct}`);
});

test("layout: several walls, trees and rocks; covers stay inside the arena; HP table", () => {
  for (const kind of ["wall", "tree", "rock"] as const) {
    assert.ok(COVERS.filter((c) => c.kind === kind).length >= 4, `too few ${kind}s`);
  }
  for (const c of COVERS) {
    assert.ok(c.x >= 0 && c.y >= 0 && c.x + c.w <= ARENA_WIDTH && c.y + c.h <= ARENA_HEIGHT);
  }
  assert.deepEqual(COVER_MAX_HP, { tree: 40, rock: 80 });
});

test("layout: varied sizes, not a grid", () => {
  assert.ok(new Set(COVERS.map((c) => `${c.w}x${c.h}`)).size >= 12);
});

test("layout: 180 degree rotational symmetry about the center, kind included", () => {
  const set = new Set(COVERS.map(key));
  for (const r of COVERS) {
    const m = { ...r, x: ARENA_WIDTH - r.x - r.w, y: ARENA_HEIGHT - r.y - r.h };
    assert.ok(set.has(key(m)), `no mirror for ${key(r)}`);
  }
  assert.equal(P1_SPAWN.x + P2_SPAWN.x, ARENA_WIDTH);
  assert.equal(P1_SPAWN.y + P2_SPAWN.y, ARENA_HEIGHT);
});

test("layout: spawn and center clearance", () => {
  for (const r of COVERS) {
    assert.ok(distToRect(P1_SPAWN, r) >= 80, "cover too close to P1 spawn");
    assert.ok(distToRect(P2_SPAWN, r) >= 80, "cover too close to P2 spawn");
    assert.ok(distToRect(ARENA_CENTER, r) >= 60, "cover too close to center");
  }
});

test("layout: spawns reachable from the center for a player-sized circle", () => {
  const N = 10; // grid cell size
  const cols = ARENA_WIDTH / N;
  const rows = ARENA_HEIGHT / N;
  const free = (cx: number, cy: number): boolean => {
    const p = { x: cx * N, y: cy * N };
    return (
      p.x >= PLAYER_RADIUS &&
      p.x <= ARENA_WIDTH - PLAYER_RADIUS &&
      p.y >= PLAYER_RADIUS &&
      p.y <= ARENA_HEIGHT - PLAYER_RADIUS &&
      !touchesCover(p)
    );
  };
  const start = [ARENA_CENTER.x / N, ARENA_CENTER.y / N] as const;
  const seen = new Set<number>([start[1] * (cols + 1) + start[0]]);
  const queue: Array<readonly [number, number]> = [start];
  while (queue.length > 0) {
    const [cx, cy] = queue.shift()!;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || ny < 0 || nx > cols || ny > rows || seen.has(ny * (cols + 1) + nx)) continue;
      if (!free(nx, ny)) continue;
      seen.add(ny * (cols + 1) + nx);
      queue.push([nx, ny]);
    }
  }
  for (const s of [P1_SPAWN, P2_SPAWN]) {
    assert.ok(seen.has((s.y / N) * (cols + 1) + s.x / N), "spawn not reachable");
  }
  let freeCells = 0;
  for (let cy = 0; cy <= rows; cy++) for (let cx = 0; cx <= cols; cx++) if (free(cx, cy)) freeCells++;
  assert.equal(seen.size, freeCells, "open floor has unreachable pockets");
});

test("resolveMove stops at the arena edge with radius margin", () => {
  const p = resolveMove({ x: 780, y: 300 }, { x: 780, y: 5000 }, PLAYER_RADIUS);
  assert.equal(p.x, 780);
  assert.equal(p.y, ARENA_HEIGHT - PLAYER_RADIUS);
  const q = resolveMove({ x: 20, y: 20 }, { x: -50, y: -50 }, PLAYER_RADIUS);
  assert.deepEqual(q, { x: PLAYER_RADIUS, y: PLAYER_RADIUS });
});

// Wall at x 330..362, y 300..500.
const WALL = COVERS.find((r) => r.kind === "wall" && r.x === 330 && r.y === 300)!;

test("resolveMove blocks entering cover and slides along it", () => {
  const from = { x: 290, y: 420 };
  const p = resolveMove(from, { x: 500, y: 420 }, PLAYER_RADIUS);
  assert.ok(p.x <= WALL.x - PLAYER_RADIUS + 1e-9 && p.x > from.x);
  assert.equal(touchesCover(p), false);
  // diagonal into the wall keeps the free axis
  const s = resolveMove({ x: WALL.x - PLAYER_RADIUS, y: 420 }, { x: WALL.x + 40, y: 480 }, PLAYER_RADIUS);
  assert.ok(s.y > 420 && s.x <= WALL.x - PLAYER_RADIUS + 1e-9);
});

test("resolveMove cannot tunnel through cover in one big step", () => {
  const p = resolveMove({ x: 290, y: 420 }, { x: 700, y: 420 }, PLAYER_RADIUS);
  assert.equal(touchesCover(p), false);
  assert.ok(p.x < WALL.x);
});

test("resolveMove with a reduced cover list passes where a cover was removed", () => {
  const rest = COVERS.filter((c) => c.id !== WALL.id);
  const p = resolveMove({ x: 290, y: 420 }, { x: 400, y: 420 }, PLAYER_RADIUS, rest);
  assert.ok(Math.abs(p.x - 400) < 1e-6);
});

test("segmentBlocked: through cover is blocked, clear line is not", () => {
  assert.equal(segmentBlocked({ x: 290, y: 420 }, { x: 500, y: 420 }), true);
  assert.equal(segmentBlocked({ x: 290, y: 250 }, { x: 500, y: 250 }), false);
  assert.equal(segmentBlocked({ x: 290, y: 420 }, { x: 400, y: 420 }, COVERS.filter((c) => c.id !== WALL.id)), false);
});

test("firstCoverHit returns the nearest cover and its distance", () => {
  const near: Cover = { id: 0, kind: "tree", x: 100, y: 90, w: 20, h: 20 };
  const far: Cover = { id: 1, kind: "wall", x: 200, y: 90, w: 20, h: 20 };
  const hit = firstCoverHit({ x: 0, y: 100 }, { x: 1, y: 0 }, [far, near]);
  assert.equal(hit?.cover, near);
  assert.equal(hit?.t, 100);
  assert.equal(firstCoverHit({ x: 0, y: 100 }, { x: -1, y: 0 }, [far, near]), undefined);
  assert.equal(firstCoverHit({ x: 0, y: 300 }, { x: 1, y: 0 }, [far, near]), undefined);
});

test("coverHitDistance honors a reduced cover list", () => {
  const dir = { x: 1, y: 0 };
  const origin = { x: 290, y: 420 };
  assert.equal(coverHitDistance(origin, dir), WALL.x - origin.x);
  assert.ok(coverHitDistance(origin, dir, COVERS.filter((c) => c.id !== WALL.id)) > WALL.x - origin.x);
  assert.equal(coverHitDistance(origin, dir, []), Infinity);
});
