import assert from "node:assert/strict";
import { test } from "node:test";
import { WEAPONS } from "@chess-boxing/types/weapons";
import { muzzlePoint, naturalSize } from "./draw";
import { juice, PROJ, SPRITES } from "./specs";

test("SPRITES and PROJ have one entry per weapon, in WEAPONS order", () => {
  assert.equal(SPRITES.length, WEAPONS.length);
  assert.equal(PROJ.length, WEAPONS.length);
});

test("every sprite carries grip and muzzle points inside its box and at least one part", () => {
  SPRITES.forEach((s, i) => {
    for (const [name, [x, y]] of [["grip", s.grip], ["muzzle", s.muzzle]] as const) {
      assert.ok(x >= 0 && x <= s.w && y >= 0 && y <= s.h, `${WEAPONS[i].name} ${name} outside ${s.w}x${s.h}`);
    }
    assert.ok(s.muzzle[0] > s.grip[0], `${WEAPONS[i].name} muzzle must lie ahead of the grip along +x`);
    assert.ok(s.parts.length > 0);
  });
});

test("projectile cores stay within the art bible range of 5 to 16 px", () => {
  for (const p of PROJ) assert.ok(p.core >= 5 && p.core <= 16);
});

test("juice intensity never decreases as damage grows (README section 10 bands)", () => {
  const damages = [...Array.from({ length: 61 }, (_, i) => i), Infinity];
  let prev = juice(damages[0]);
  for (const d of damages.slice(1)) {
    const j = juice(d);
    assert.ok(j.frames >= prev.frames && j.shake >= prev.shake && j.shakeMs >= prev.shakeMs && j.number >= prev.number, `damage ${d}`);
    assert.ok(j.squash <= prev.squash, `squash at damage ${d}`);
    prev = j;
  }
});

test("juice matches the README section 10 band rows", () => {
  assert.deepEqual(juice(8), { frames: 1, shake: 0, shakeMs: 0, number: 16, squash: 0.85 });
  assert.deepEqual(juice(25), { frames: 2, shake: 2, shakeMs: 80, number: 20, squash: 0.75 });
  assert.deepEqual(juice(40), { frames: 3, shake: 4, shakeMs: 120, number: 24, squash: 0.7 });
  assert.deepEqual(juice(60), { frames: 4, shake: 6, shakeMs: 180, number: 30, squash: 0.65 });
  assert.deepEqual(juice(Infinity), juice(60));
});

test("muzzlePoint at aim 0 is the sprite's muzzle minus grip, scaled by size", () => {
  SPRITES.forEach((s, i) => {
    const [x, y] = muzzlePoint(i, naturalSize(i), 0);
    assert.ok(Math.abs(x - (s.muzzle[0] - s.grip[0])) < 1e-9);
    assert.ok(Math.abs(y - (s.muzzle[1] - s.grip[1])) < 1e-9);
    const [x2, y2] = muzzlePoint(i, naturalSize(i) * 2, 0);
    assert.ok(Math.abs(x2 - 2 * x) < 1e-9 && Math.abs(y2 - 2 * y) < 1e-9);
  });
});

test("muzzlePoint rotates with the aim and keeps its distance from the grip", () => {
  const [x0, y0] = muzzlePoint(0, 40, 0);
  const [x, y] = muzzlePoint(0, 40, Math.PI / 2);
  assert.ok(Math.abs(x - -y0) < 1e-9 && Math.abs(y - x0) < 1e-9);
  assert.ok(Math.abs(Math.hypot(x, y) - Math.hypot(x0, y0)) < 1e-9);
  const [fx, fy] = muzzlePoint(0, 40, Math.PI);
  assert.ok(Math.abs(fx + x0) < 1e-9 && Math.abs(fy + y0) < 1e-9);
});
