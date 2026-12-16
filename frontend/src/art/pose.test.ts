import assert from "node:assert/strict";
import { test } from "node:test";
import { hitPose, hopPose, idlePose, restPose, withExpression } from "./pose";

const volume = (p: { squashX: number; squashY: number }): number => p.squashX * p.squashY;
const steps = Array.from({ length: 21 }, (_, i) => i * 0.05);

test("restPose is the identity pose", () => {
  const p = restPose();
  assert.equal(p.squashX, 1);
  assert.equal(p.squashY, 1);
  assert.equal(p.lift, 0);
  assert.equal(p.lean, 0);
  assert.equal(p.expression, "neutral");
  assert.equal(p.blink, false);
});

test("hopPose starts and ends at rest, and leaves the ground mid-hop", () => {
  for (const p of [hopPose(0), hopPose(1)]) {
    assert.ok(Math.abs(p.squashX - 1) < 1e-9 && Math.abs(p.squashY - 1) < 1e-9);
    assert.equal(p.lift, 0);
  }
  const mid = hopPose(0.5);
  assert.ok(mid.lift > 0);
  assert.ok(mid.squashY > 1);
});

test("hopPose roughly preserves volume", () => {
  for (const t of steps) assert.ok(Math.abs(volume(hopPose(t)) - 1) <= 0.15, `volume at ${t}`);
});

test("hopPose squashes before takeoff and after landing", () => {
  assert.ok(hopPose(0.18).squashY < 1);
  assert.ok(hopPose(0.78).squashY < 1);
});

test("hitPose roughly preserves volume, winces while recovering and rests at 1", () => {
  for (const t of steps) assert.ok(Math.abs(volume(hitPose(t)) - 1) <= 0.15, `volume at ${t}`);
  assert.equal(hitPose(0.1).expression, "wince");
  assert.equal(hitPose(0.5).expression, "wince");
  assert.ok(hitPose(0.1).squashY < 0.8);
  assert.deepEqual(hitPose(1), restPose());
});

test("poses clamp out-of-range progress", () => {
  assert.deepEqual(hopPose(-1), hopPose(0));
  assert.deepEqual(hitPose(2), hitPose(1));
});

test("idlePose stays within a subtle squash range", () => {
  for (let t = 0; t < 10000; t += 37) {
    const p = idlePose(t, 3);
    assert.ok(p.squashX >= 0.95 && p.squashX <= 1.05);
    assert.ok(p.squashY >= 0.95 && p.squashY <= 1.05);
    assert.equal(p.lift, 0);
  }
});

test("idlePose is deterministic and seed-dependent", () => {
  assert.deepEqual(idlePose(1234, 2), idlePose(1234, 2));
  assert.notDeepEqual(idlePose(1234, 1), idlePose(1234, 2));
});

test("idlePose blinks periodically but briefly", () => {
  let blinking = 0;
  const total = 20000;
  for (let t = 0; t < total; t++) if (idlePose(t, 0).blink) blinking++;
  assert.ok(blinking > 0 && blinking < total * 0.1);
});

test("withExpression changes only the expression", () => {
  const p = withExpression(restPose(), "grin");
  assert.equal(p.expression, "grin");
  assert.deepEqual({ ...p, expression: "neutral" }, restPose());
});
