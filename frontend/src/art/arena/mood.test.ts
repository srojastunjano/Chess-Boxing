import assert from "node:assert/strict";
import { test } from "node:test";
import { ARENA_HEIGHT, ARENA_WIDTH } from "@chess-boxing/types/arena";
import {
  ASH_COUNT,
  ashAt,
  easeToward,
  finaleBlend,
  FINALE_TIER,
  FOG_COUNT,
  fogAt,
  moodTints,
  tierDarken,
  vignetteAlpha,
} from "./mood";

const near = (a: number, b: number, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} vs ${b}`);

test("tierDarken hits the README table values", () => {
  for (const [tier, d] of [[1, 0], [4, 0.06], [8, 0.15], [12, 0.24], [15, 0.3], [16, 0.32]] as const) near(tierDarken(tier), d);
});

test("tierDarken is continuous, never decreasing, linear between steps and capped at 0.32", () => {
  near(tierDarken(6), 0.105);
  let prev = tierDarken(1);
  for (let t = 1; t <= 16; t += 0.05) {
    const d = tierDarken(t);
    assert.ok(d >= prev - 1e-12 && d - prev < 0.01);
    prev = d;
  }
  near(tierDarken(0), 0);
  near(tierDarken(40), 0.32);
});

test("easeToward approaches the target without overshoot, independent of frame size", () => {
  let x = 1;
  for (let i = 0; i < 10; i++) x = easeToward(x, 5, 16, 600);
  const once = easeToward(1, 5, 160, 600);
  near(x, once, 1e-9);
  assert.ok(x > 1 && x < 5);
  assert.equal(easeToward(1, 5, 16, 0), 5);
  assert.equal(easeToward(1, 5, 0, 600), 1);
});

test("finaleBlend is 0 below the last step and 1 at the finale tier", () => {
  assert.equal(finaleBlend(1), 0);
  assert.equal(finaleBlend(FINALE_TIER - 1), 0);
  near(finaleBlend(FINALE_TIER - 0.5), 0.5);
  assert.equal(finaleBlend(FINALE_TIER), 1);
  assert.equal(finaleBlend(99), 1);
});

test("moodTints: tier 1 only has the dusk grade; darkening and finale only affect the world as specified", () => {
  const t1 = moodTints(1);
  // dusk multiply at 0.2 (blue-violet): red lowest, blue highest
  assert.ok(t1.world[0] < t1.world[2] && t1.world[2] < 255);
  const t15 = moodTints(15);
  const t16 = moodTints(16);
  for (let c = 0; c < 3; c++) {
    assert.ok(t15.world[c]! < t1.world[c]!);
    assert.ok(t15.actors[c]! < t1.actors[c]!);
    assert.ok(t15.actors[c]! > t15.world[c]!, "actors darken less than the world");
  }
  // finale shifts the world toward red (green and blue drop more than red) and leaves characters alone
  assert.ok(t16.world[0] / t15.world[0] > t16.world[1] / t15.world[1]);
  assert.ok(t16.world[0] / t15.world[0] > t16.world[2] / t15.world[2]);
  assert.ok(t16.actors[0] < t15.actors[0] && t16.actors[0] > t15.actors[0] * 0.95, "only the extra darkening step, no finale tint");
});

test("moodTints stays inside 0..255 and the darkest world still keeps cover readable", () => {
  for (let t = 1; t <= 16; t += 0.25) {
    const { world, actors } = moodTints(t);
    for (const c of [...world, ...actors]) assert.ok(c >= 0 && c <= 255);
    for (const c of world) assert.ok(c > 255 * 0.3);
  }
});

test("vignette pulses 0.25 to 0.45 at 1 Hz in the finale and is calm when reduced", () => {
  near(vignetteAlpha(1, 0.25, false), 0.45);
  near(vignetteAlpha(1, 0.75, false), 0.25);
  near(vignetteAlpha(1, 1.25, false), vignetteAlpha(1, 0.25, false));
  assert.equal(vignetteAlpha(0, 0.25, false), 0);
  near(vignetteAlpha(0.5, 0.25, false), 0.225);
  near(vignetteAlpha(1, 0.25, true), 0.35);
  near(vignetteAlpha(1, 0.75, true), 0.35);
});

test("ash flecks are deterministic, stay in the arena and drift down-left", () => {
  assert.deepEqual(ashAt(7, 3.2), ashAt(7, 3.2));
  for (let i = 0; i < ASH_COUNT; i++) {
    for (const t of [0, 1.7, 55]) {
      const a = ashAt(i, t);
      assert.ok(a.x >= 0 && a.x < ARENA_WIDTH && a.y >= 0 && a.y < ARENA_HEIGHT);
    }
  }
  const a0 = ashAt(3, 10);
  const a1 = ashAt(3, 10.2);
  assert.ok(a1.y > a0.y || a1.y < 20); // falls (or wrapped to the top)
  assert.ok(a1.x < a0.x || a1.x > ARENA_WIDTH - 20); // moves left (or wrapped to the right)
});

test("fog ellipses are deterministic, inside the arena and sway slowly", () => {
  for (let i = 0; i < FOG_COUNT; i++) {
    const f = fogAt(i, 0);
    assert.deepEqual(f, fogAt(i, 0));
    assert.ok(f.x > 0 && f.x < ARENA_WIDTH && f.y > 0 && f.y < ARENA_HEIGHT);
    assert.ok(Math.abs(fogAt(i, 1).x - f.x) < 10);
  }
});
