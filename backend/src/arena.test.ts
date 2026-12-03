import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ARENA_CENTER,
  ARENA_HEIGHT,
  ARENA_WIDTH,
  COVERS,
  P1_SPAWN,
  P2_SPAWN,
  PLAYER_RADIUS,
  circleHitsRect,
  resolveMove,
  segmentBlocked,
  type Rect,
  type Vec2,
} from "@chess-boxing/types/arena";

const overlaps = (a: Rect, b: Rect): boolean =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const key = (r: Rect): string => `${r.x},${r.y},${r.w},${r.h}`;
const distToRect = (p: Vec2, r: Rect): number =>
  Math.hypot(
    p.x - Math.min(r.x + r.w, Math.max(r.x, p.x)),
    p.y - Math.min(r.y + r.h, Math.max(r.y, p.y)),
  );
const touchesCover = (p: Vec2): boolean => COVERS.some((r) => circleHitsRect(p, PLAYER_RADIUS, r));

test("layout: 12-16 covers, no overlaps, 25-30% coverage", () => {
  assert.ok(COVERS.length >= 12 && COVERS.length <= 16);
  for (let i = 0; i < COVERS.length; i++) {
    for (let j = i + 1; j < COVERS.length; j++) {
      assert.equal(overlaps(COVERS[i]!, COVERS[j]!), false, `covers ${i} and ${j} overlap`);
    }
  }
  const covered = COVERS.reduce((sum, r) => sum + r.w * r.h, 0);
  const pct = covered / (ARENA_WIDTH * ARENA_HEIGHT);
  assert.ok(pct >= 0.25 && pct <= 0.3, `coverage ${pct}`);
});

test("layout: 180 degree rotational symmetry about the center", () => {
  const set = new Set(COVERS.map(key));
  for (const r of COVERS) {
    const m = { x: ARENA_WIDTH - r.x - r.w, y: ARENA_HEIGHT - r.y - r.h, w: r.w, h: r.h };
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
});

test("resolveMove stops at the arena edge with radius margin", () => {
  const p = resolveMove({ x: 600, y: 300 }, { x: 600, y: 5000 }, PLAYER_RADIUS);
  assert.equal(p.x, 600);
  assert.equal(p.y, ARENA_HEIGHT - PLAYER_RADIUS);
  const q = resolveMove({ x: 20, y: 20 }, { x: -50, y: -50 }, PLAYER_RADIUS);
  assert.deepEqual(q, { x: PLAYER_RADIUS, y: PLAYER_RADIUS });
});

test("resolveMove blocks entering cover and slides along it", () => {
  const c = COVERS.find((r) => r.x === 220 && r.y === 160)!; // 220..300 x 160..320
  const from = { x: 180, y: 200 };
  const p = resolveMove(from, { x: 400, y: 200 }, PLAYER_RADIUS);
  assert.ok(p.x <= c.x - PLAYER_RADIUS + 1e-9 && p.x > from.x);
  assert.equal(touchesCover(p), false);
  // diagonal into the wall keeps the free axis
  const s = resolveMove({ x: c.x - PLAYER_RADIUS, y: 200 }, { x: c.x + 40, y: 260 }, PLAYER_RADIUS);
  assert.ok(s.y > 200 && s.x <= c.x - PLAYER_RADIUS + 1e-9);
});

test("resolveMove cannot tunnel through cover in one big step", () => {
  const p = resolveMove({ x: 180, y: 250 }, { x: 700, y: 250 }, PLAYER_RADIUS);
  assert.equal(touchesCover(p), false);
  assert.ok(p.x < 220);
});

test("segmentBlocked: through cover is blocked, clear line is not", () => {
  assert.equal(segmentBlocked({ x: 180, y: 250 }, { x: 400, y: 250 }), true);
  assert.equal(segmentBlocked({ x: 180, y: 340 }, { x: 400, y: 340 }), false);
});
