import assert from "node:assert/strict";
import { test } from "node:test";
import { CAPTURE_HIT_MS, CARRY_LIFT, DROP_HIT_MS, DROP_MS, GHOST_MS, HOP_MS, SHAKE_MS, VICTORY_MS, dropPose, ghostFrame, spriteFrame, victoryPose, type SpriteState } from "./anim";

const base: SpriteState = { victor: false, checked: false, carried: false, idle: false, motion: true, seed: 1 };
const hopState: SpriteState = { ...base, hop: { dx: -2, dy: 3 } };

test("a hopping piece starts on its origin square and lands on its own", () => {
  const start = spriteFrame(hopState, 0, null, 0);
  assert.equal(start.ox, -2);
  assert.equal(start.oy, 3);
  const end = spriteFrame(hopState, HOP_MS, null, 0);
  assert.equal(end.ox, 0);
  assert.equal(end.oy, 0);
  assert.equal(end.busy, false);
});

test("the hop travels only while airborne and leaves the ground mid-hop", () => {
  const crouch = spriteFrame(hopState, HOP_MS * 0.1, null, 0);
  assert.equal(crouch.ox, -2);
  const mid = spriteFrame(hopState, HOP_MS * 0.47, null, 0);
  assert.ok(mid.pose.lift > 0);
  assert.ok(Math.abs(mid.ox) < 2 && Math.abs(mid.ox) > 0);
  assert.equal(spriteFrame(hopState, HOP_MS * 0.5, null, 0).busy, true);
});

test("the capturer does its victory hop with a grin after landing, then stops", () => {
  const s = { ...hopState, victor: true };
  const during = spriteFrame(s, HOP_MS + VICTORY_MS / 2, null, 0);
  assert.equal(during.pose.expression, "grin");
  assert.ok(during.pose.lift > 0);
  assert.equal(during.busy, true);
  assert.equal(during.ox, 0);
  assert.equal(spriteFrame(s, HOP_MS + VICTORY_MS + 1, null, 0).busy, false);
  assert.ok(victoryPose(0.5).lift <= 0.1 + 1e-9);
});

test("a checked piece sweats, and shakes 2 px for 270 ms only", () => {
  const s = { ...base, checked: true };
  const f = spriteFrame(s, 5000, 30, 0);
  assert.equal(f.pose.expression, "sweat");
  assert.ok(Math.abs(f.shake) > 0 && Math.abs(f.shake) <= 2);
  assert.equal(f.busy, true);
  const later = spriteFrame(s, 5000, SHAKE_MS, 0);
  assert.equal(later.shake, 0);
  assert.equal(later.busy, false);
  assert.equal(later.pose.expression, "sweat");
});

test("reduced motion: no hop, no shake, no victory", () => {
  const s = { ...hopState, victor: true, checked: true, motion: false };
  const f = spriteFrame(s, 10, 10, 0);
  assert.equal(f.ox, 0);
  assert.equal(f.shake, 0);
  assert.equal(f.busy, false);
  assert.equal(f.pose.expression, "sweat");
});

test("a carried piece floats at carry height, stretched, and sways only with motion on", () => {
  const held = spriteFrame({ ...base, carried: true }, 0, null, 350);
  assert.equal(held.pose.lift, CARRY_LIFT);
  assert.ok(held.pose.squashY > 1);
  assert.notEqual(held.pose.lean, 0);
  assert.equal(held.busy, true);
  const still = spriteFrame({ ...base, carried: true, motion: false }, 0, null, 350);
  assert.equal(still.pose.lean, 0);
  assert.equal(still.busy, false);
});

test("a placed piece drops from carry height, touches down at DROP_HIT_MS, squashes, then rests in place", () => {
  const s = { ...base, drop: true };
  assert.equal(spriteFrame(s, 0, null, 0).pose.lift, CARRY_LIFT);
  assert.ok(spriteFrame(s, DROP_HIT_MS / 2, null, 0).pose.lift < CARRY_LIFT);
  assert.equal(dropPose(DROP_HIT_MS / DROP_MS).lift, 0);
  const land = spriteFrame(s, DROP_HIT_MS + 20, null, 0);
  assert.ok(land.pose.squashY < 1);
  assert.equal(land.ox, 0);
  assert.equal(land.busy, true);
  const done = spriteFrame(s, DROP_MS, null, 0);
  assert.equal(done.pose.lift, 0);
  assert.equal(done.busy, false);
  // a capturing drop goes straight into the victory hop
  assert.equal(spriteFrame({ ...s, victor: true }, DROP_MS + VICTORY_MS / 2, null, 0).pose.expression, "grin");
  // reduced motion: no fall
  assert.equal(spriteFrame({ ...s, motion: false }, 0, null, 0).pose.lift, 0);
});

test("ghost of a dropped-on piece is hit when the drop touches down", () => {
  assert.equal(ghostFrame(DROP_HIT_MS - 1, DROP_HIT_MS).pose.squashY, 1);
  assert.ok(ghostFrame(DROP_HIT_MS + 100, DROP_HIT_MS).pose.squashY < 1);
  assert.equal(ghostFrame(DROP_HIT_MS + 500, DROP_HIT_MS).done, true);
});

test("idle only breathes when asked to", () => {
  assert.equal(spriteFrame(base, 0, null, 1234).pose.squashY, 1);
  const idle = spriteFrame({ ...base, idle: true }, 0, null, 800);
  assert.notEqual(idle.pose.squashY, 1);
  assert.equal(idle.busy, false);
});

test("ghost: stands until the hit, flattens to 0.2 height, then poofs and is done at the end", () => {
  assert.equal(ghostFrame(0).pose.squashY, 1);
  assert.equal(ghostFrame(CAPTURE_HIT_MS - 1).pose.squashY, 1);
  const flat = ghostFrame(CAPTURE_HIT_MS + 200);
  assert.ok(Math.abs(flat.pose.squashY - 0.2) < 1e-9);
  assert.equal(flat.alpha, 1);
  const poof = ghostFrame(CAPTURE_HIT_MS + 200 + 150);
  assert.equal(poof.puffs.length, 8);
  assert.ok(poof.alpha < 1 && poof.alpha > 0);
  assert.ok(poof.puffs.every((p) => p.alpha > 0 && p.alpha <= 0.6));
  assert.equal(poof.done, false);
  const end = ghostFrame(GHOST_MS);
  assert.equal(end.done, true);
  assert.equal(end.puffs.length, 0);
});
