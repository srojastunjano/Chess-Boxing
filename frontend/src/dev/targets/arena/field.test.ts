import assert from "node:assert/strict";
import { test } from "node:test";
import { ARENA_HEIGHT, ARENA_WIDTH } from "@chess-boxing/types/arena";
import { makeVitality, rampColor } from "./field";

test("vitality is exactly antisymmetric under 180 degree rotation", () => {
  for (const seed of [1, 1600800]) {
    const v = makeVitality(seed);
    for (let x = 3; x < ARENA_WIDTH; x += 97) {
      for (let y = 5; y < ARENA_HEIGHT; y += 61) {
        assert.ok(Math.abs(v(x, y) + v(ARENA_WIDTH - x, ARENA_HEIGHT - y)) < 1e-9);
      }
    }
  }
});

test("each base starts on its own side of the front", () => {
  const v = makeVitality(1600800);
  assert.ok(v(40, ARENA_HEIGHT - 40) > 0.5);
  assert.ok(v(ARENA_WIDTH - 40, 40) < -0.5);
});

test("ramp is clamped at both ends", () => {
  assert.deepEqual(rampColor(5), rampColor(1));
  assert.deepEqual(rampColor(-5), rampColor(-1));
});
