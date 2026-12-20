import assert from "node:assert/strict";
import { test } from "node:test";
import {
  BANNER_TIMINGS,
  REDUCED_BANNER_TIMINGS,
  advanceTrack,
  bannerDurationMs,
  bannerSchedule,
  bannerStage,
  bannerText,
  startTrack,
  trackRound,
  wipeDirection,
} from "./timing";

test("banner lasts about 1.5 s, reduced motion about 1.3 s", () => {
  assert.equal(bannerDurationMs(false), 1500);
  assert.equal(bannerDurationMs(true), 1300);
});

test("bannerStage walks pop, hold, out, done at the stage boundaries", () => {
  const t = BANNER_TIMINGS;
  assert.equal(bannerStage(0, false), "pop");
  assert.equal(bannerStage(t.pop - 1, false), "pop");
  assert.equal(bannerStage(t.pop, false), "hold");
  assert.equal(bannerStage(t.pop + t.hold - 1, false), "hold");
  assert.equal(bannerStage(t.pop + t.hold, false), "out");
  assert.equal(bannerStage(1499, false), "out");
  assert.equal(bannerStage(1500, false), "done");
  assert.equal(bannerStage(99999, false), "done");
});

test("reduced motion uses its own shorter pop and out", () => {
  const t = REDUCED_BANNER_TIMINGS;
  assert.equal(bannerStage(t.pop - 1, true), "pop");
  assert.equal(bannerStage(t.pop, true), "hold");
  assert.equal(bannerStage(t.pop + t.hold, true), "out");
  assert.equal(bannerStage(1300, true), "done");
});

test("bannerSchedule is increasing and agrees with bannerStage", () => {
  for (const reduced of [false, true]) {
    const sched = bannerSchedule(reduced);
    for (let i = 1; i < sched.length; i++) assert.ok(sched[i].atMs > sched[i - 1].atMs);
    for (const s of sched) assert.equal(bannerStage(s.atMs, reduced), s.stage);
  }
});

test("wipe direction follows the phase change and is absent at match start", () => {
  assert.equal(wipeDirection("chess", "gun"), "up-right");
  assert.equal(wipeDirection("gun", "chess"), "down-left");
  assert.equal(wipeDirection(null, "chess"), null);
  assert.equal(wipeDirection("chess", "chess"), null);
});

test("round counting: gun phase N is ROUND N, the chess after it opens ROUND N+1", () => {
  let track = startTrack("chess");
  const seen: string[] = [bannerText(track.phase, trackRound(track))];
  for (const phase of ["gun", "chess", "gun", "chess"] as const) {
    track = advanceTrack(track, phase);
    seen.push(bannerText(track.phase, trackRound(track)));
  }
  assert.deepEqual(seen, [
    "ROUND 1 — CHESS!",
    "ROUND 1 — GUN!",
    "ROUND 2 — CHESS!",
    "ROUND 2 — GUN!",
    "ROUND 3 — CHESS!",
  ]);
});

test("advanceTrack returns the same track for an unchanged phase and a new key otherwise", () => {
  const a = startTrack("chess");
  assert.equal(advanceTrack(a, "chess"), a);
  const b = advanceTrack(a, "gun");
  assert.notEqual(b.key, a.key);
  assert.equal(b.from, "chess");
});

test("starting in the gun phase counts it as round 1", () => {
  assert.equal(trackRound(startTrack("gun")), 1);
});
