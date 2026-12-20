import assert from "node:assert/strict";
import { test } from "node:test";
import { PALETTE } from "@chess-boxing/types/palette";
import {
  POSE_MS,
  deathPose,
  dizzyPhase,
  hitPose,
  hopPose,
  idlePose,
  lungePose,
  recoilPose,
  reloadPose,
  restPose,
  runPose,
  slumpPose,
  spawnPose,
  tierUpPose,
  withExpression,
  type Pose,
} from "./pose";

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

const near = (a: number, b: number, eps = 1e-9): boolean => Math.abs(a - b) <= eps;
const isRest = (p: Pose): boolean => near(p.squashX, 1) && near(p.squashY, 1) && p.lift === 0 && near(p.lean, 0) && !p.offsetX && !p.offsetY;

test("loop and one-shot lengths follow the animation table", () => {
  assert.equal(POSE_MS.hop, 700);
  assert.equal(POSE_MS.hit, 600);
  assert.equal(POSE_MS.run, 560);
  assert.equal(POSE_MS.recoil, 90);
  assert.equal(POSE_MS.death, 600);
  assert.equal(POSE_MS.spawn, 500);
  assert.equal(POSE_MS.tierUp, 700);
  assert.equal(POSE_MS.lunge, 260);
});

test("runPose repeats every step (280 ms), squashes at contact and stretches mid-stride", () => {
  for (let t = 0; t < 600; t += 41) {
    const a = runPose(t, 0.5, 2);
    const b = runPose(t + POSE_MS.run / 2, 0.5, 2);
    for (const k of ["squashX", "squashY", "lift", "lean"] as const) assert.ok(near(a[k], b[k], 1e-9), `${k} at ${t}`);
  }
  assert.ok(near(runPose(0).squashY, 0.95));
  assert.ok(near(runPose(140).squashY, 1.04));
  assert.equal(runPose(0).lift, 0);
  assert.ok(near(runPose(140).lift, 0.03));
  for (let t = 0; t < 560; t += 7) assert.ok(near(volume(runPose(t)), 1), `volume at ${t}`);
});

test("runPose leans toward the velocity, clamped", () => {
  assert.ok(near(runPose(0, 1).lean, 0.12));
  assert.ok(near(runPose(0, -1).lean, -0.12));
  assert.ok(near(runPose(0, 5).lean, 0.12));
  assert.equal(runPose(0, 0).lean, 0);
});

test("runPose is deterministic and seed-dependent", () => {
  assert.deepEqual(runPose(123, 1, 4), runPose(123, 1, 4));
  assert.notDeepEqual(runPose(123, 1, 1), runPose(123, 1, 2));
});

test("recoilPose kicks back along aim, peaks at 0.2, scales with strength and settles at rest", () => {
  const peak = recoilPose(0.2, 1, 0);
  assert.ok(near(peak.offsetX ?? 0, -0.04));
  assert.ok(near(peak.squashY, 0.96));
  assert.ok(near(volume(peak), 1));
  assert.ok(near(recoilPose(0.2, 0.5, 0).offsetX ?? 0, -0.02));
  assert.ok(near(recoilPose(0.2, 1, Math.PI / 2).offsetY ?? 0, -0.04));
  assert.ok(isRest(recoilPose(0)));
  assert.ok(isRest(recoilPose(1)));
  assert.deepEqual(recoilPose(0.4, 1, 1), recoilPose(0.4, 1, 1));
});

test("reloadPose crouches at 0.2, hops at 0.6, fumbles until done and settles at rest", () => {
  assert.ok(near(reloadPose(0.2).squashY, 0.94));
  assert.ok(near(reloadPose(0.6).lift, 0.04));
  assert.equal(reloadPose(0.1).lift, 0);
  assert.equal(reloadPose(0.5).expression, "fumble");
  for (const t of steps) assert.ok(near(volume(reloadPose(t)), 1), `volume at ${t}`);
  assert.deepEqual(reloadPose(1), restPose());
  assert.equal(reloadPose(0).expression, "fumble"); // the face changes on the event frame
});

test("deathPose stretches with ko eyes, flattens to 0.15, then fades out", () => {
  assert.ok(near(deathPose(0.15).squashY, 1.2));
  assert.ok(near(deathPose(0.55).squashY, 0.15));
  assert.ok(deathPose(0.55).squashX > 1);
  for (const t of steps) assert.equal(deathPose(t).expression, "ko");
  assert.equal(deathPose(0.5).alpha, 1);
  assert.equal(deathPose(1).alpha, 0);
  assert.ok((deathPose(0.8).alpha ?? 1) < 1);
  assert.ok(near(volume(deathPose(0.15)), 1));
});

test("spawnPose pops in with overshoot, dizzy, and ends at rest", () => {
  assert.ok(near(spawnPose(0).squashY, 0.1));
  assert.ok(near(spawnPose(0.4).squashY, 1.2));
  assert.ok(near(volume(spawnPose(0.4)), 1));
  assert.equal(spawnPose(0).alpha, 0);
  assert.equal(spawnPose(0.5).expression, "dizzy");
  assert.ok(near(spawnPose(1).squashY, 1) && near(spawnPose(1).squashX, 1));
  assert.equal(spawnPose(1).alpha, 1);
});

test("dizzyPhase turns once per 600 ms", () => {
  assert.equal(dizzyPhase(0), 0);
  assert.ok(near(dizzyPhase(600), Math.PI * 2));
  assert.ok(near(spawnPose(0.6).dizzyPhase ?? 0, dizzyPhase(0.6 * POSE_MS.spawn)));
});

test("tierUpPose crouches to 0.8, jumps to 1.2 at 0.4 with lift 0.15 mid-air, lands at 0.85 and grins", () => {
  assert.ok(near(tierUpPose(0.2).squashY, 0.8));
  assert.ok(near(tierUpPose(0.4).squashY, 1.2));
  assert.ok(near(tierUpPose(0.75).squashY, 0.85));
  assert.ok(near(tierUpPose(0.45).lift, 0.15, 0.001));
  assert.equal(tierUpPose(0.1).lift, 0);
  assert.equal(tierUpPose(0.3).expression, "neutral");
  assert.equal(tierUpPose(0.6).expression, "grin");
  for (const t of steps) assert.ok(near(volume(tierUpPose(t)), 1), `volume at ${t}`);
  assert.deepEqual(tierUpPose(1), restPose());
});

test("lungePose winds up, lunges 0.3 size along dir with sx 1.15, recovers", () => {
  const wind = lungePose(0.25, 0);
  assert.ok(near(wind.lean, -0.15));
  assert.ok(near(wind.squashY, 0.92));
  const lunge = lungePose(0.5, 0);
  assert.ok(near(lunge.offsetX ?? 0, 0.3));
  assert.ok(near(lunge.squashX, 1.15));
  assert.ok(near(lungePose(0.5, Math.PI).offsetX ?? 0, -0.3));
  assert.ok(near(lungePose(0.25, Math.PI).lean, 0.15)); // winds up the other way when lunging left
  assert.ok(near(lunge.offsetY ?? 0, 0));
  assert.ok(near(lungePose(0.5, Math.PI / 2).offsetY ?? 0, 0.3));
  for (const t of steps) assert.ok(near(volume(lungePose(t, 1)), 1), `volume at ${t}`);
  assert.ok(isRest(lungePose(0, 0.7)));
  assert.ok(isRest(lungePose(1, 0.7)));
});

test("slumpPose is slumped, breathes at half the idle amplitude and loops every 3200 ms", () => {
  let lo = Infinity;
  let hi = -Infinity;
  for (let t = 0; t < POSE_MS.idle; t += 20) {
    const p = slumpPose(t, 1);
    lo = Math.min(lo, p.squashY);
    hi = Math.max(hi, p.squashY);
    assert.ok(near(volume(p), 1));
    assert.ok(near(p.squashY, slumpPose(t + POSE_MS.idle, 1).squashY));
  }
  assert.ok(near((lo + hi) / 2, 0.88, 0.005));
  assert.ok(hi - lo <= 0.03 * 0.88 + 1e-9);
  assert.ok(Math.abs(slumpPose(0).lean - 0.15) <= 0.01 + 1e-9);
  assert.equal(slumpPose(0).expression, "sweat");
  assert.equal(slumpPose(0, 0, "ko").expression, "ko");
});

test("new poses are deterministic and clamp progress", () => {
  assert.deepEqual(deathPose(0.3), deathPose(0.3));
  assert.deepEqual(spawnPose(-1), spawnPose(0));
  assert.deepEqual(deathPose(9), deathPose(1));
  assert.deepEqual(lungePose(2, 1), lungePose(1, 1));
});

test("facing defaults to right: poses leave it unset", () => {
  for (const p of [restPose(), hopPose(0.5), runPose(10), deathPose(0.2)]) assert.equal(p.facing, undefined);
});

const lin = (c: number): number => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const luminance = (hex: string): number => {
  const [r, g, b] = [1, 3, 5].map((i) => lin(parseInt(hex.slice(i, i + 2), 16) / 255));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

test("ember main fill is at least 2:1 against the forest main fill, and lighter than the old ember base", () => {
  const ratio = (luminance(PALETTE.team.p2.body) + 0.05) / (luminance(PALETTE.team.p1.base) + 0.05);
  assert.ok(ratio >= 2, `ratio ${ratio}`);
  assert.ok(luminance(PALETTE.team.p2.body) > luminance(PALETTE.team.p2.base));
});
