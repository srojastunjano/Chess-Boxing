import assert from "node:assert/strict";
import { test } from "node:test";
import { BLIGHT_MAX_RADIUS, BLIGHT_MIN_RADIUS } from "@chess-boxing/types/arena";
import { ARENA_CENTER } from "./arena";
import { blightHud, isInBlight, needsBlightRedraw } from "./blight";

const at = (dx: number, dy = 0) => ({ x: ARENA_CENTER.x + dx, y: ARENA_CENTER.y + dy });

test("isInBlight is true only strictly outside the safe circle", () => {
  assert.equal(isInBlight(at(0), 300), false);
  assert.equal(isInBlight(at(299), 300), false);
  assert.equal(isInBlight(at(300), 300), false);
  assert.equal(isInBlight(at(301), 300), true);
  assert.equal(isInBlight(at(-301), 300), true);
  assert.equal(isInBlight(at(0, 301), 300), true);
  assert.equal(isInBlight(at(220, 220), 300), true); // diagonal distance ~311
});

test("isInBlight is false when there is no blight", () => {
  assert.equal(isInBlight({ x: 0, y: 0 }, null), false);
});

test("needsBlightRedraw only fires on a change of at least 1 px or an appearance/disappearance", () => {
  assert.equal(needsBlightRedraw(null, null), false);
  assert.equal(needsBlightRedraw(null, BLIGHT_MAX_RADIUS), true);
  assert.equal(needsBlightRedraw(400, null), true);
  assert.equal(needsBlightRedraw(400, 400), false);
  assert.equal(needsBlightRedraw(400, 399.5), false);
  assert.equal(needsBlightRedraw(400, 399), true);
  assert.equal(needsBlightRedraw(400, 401.2), true);
});

test("blightHud shows nothing without a blight", () => {
  assert.deepEqual(blightHud(null, at(900), true), { status: null, warning: null });
});

test("blightHud says closing while shrinking and closed at the minimum radius", () => {
  assert.equal(blightHud(BLIGHT_MAX_RADIUS, at(0), true).status, "Blight closing");
  assert.equal(blightHud(BLIGHT_MIN_RADIUS + 1, at(0), true).status, "Blight closing");
  assert.equal(blightHud(BLIGHT_MIN_RADIUS, at(0), true).status, "Blight closed");
});

test("blightHud warns only a living player standing outside the circle", () => {
  assert.equal(blightHud(400, at(0), true).warning, null);
  assert.equal(blightHud(400, at(450), true).warning, "In the blight! −10 HP/s");
  assert.equal(blightHud(400, at(450), false).warning, null);
});
