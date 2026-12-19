import assert from "node:assert/strict";
import { test } from "node:test";
import { WEAPONS } from "@chess-boxing/types/weapons";
import {
  clockState,
  formatLowTime,
  formatMmSs,
  hpBand,
  isLowAmmo,
  ladderCell,
  pipCount,
  roundTimerLow,
  uScale,
} from "./helpers";

test("uScale is 1 at 1366, 1.25 at 1920, linear between and clamped outside", () => {
  assert.equal(uScale(1366), 1);
  assert.equal(uScale(1920), 1.25);
  assert.equal(uScale(1000), 1);
  assert.equal(uScale(3840), 1.25);
  assert.ok(Math.abs(uScale(1643) - 1.125) < 1e-9);
});

test("hpBand: more than 50 ok, 26 to 50 mid, 25 or less low", () => {
  assert.equal(hpBand(100), "ok");
  assert.equal(hpBand(51), "ok");
  assert.equal(hpBand(50), "mid");
  assert.equal(hpBand(26), "mid");
  assert.equal(hpBand(25), "low");
  assert.equal(hpBand(1), "low");
  assert.equal(hpBand(0), "low");
});

test("hpBand uses the displayed (rounded up) HP", () => {
  assert.equal(hpBand(50.4), "ok");
  assert.equal(hpBand(25.2), "mid");
  assert.equal(hpBand(24.9), "low");
});

test("pipCount: pips for magazines of 12 or fewer, none for larger or infinite", () => {
  assert.equal(pipCount(12), 12);
  assert.equal(pipCount(1), 1);
  assert.equal(pipCount(13), null);
  assert.equal(pipCount(30), null);
  assert.equal(pipCount(Infinity), null);
});

test("pip weapons match weapons.md section 6", () => {
  const pips = WEAPONS.filter((w) => pipCount(w.magazine) !== null).map((w) => w.name);
  assert.deepEqual(pips.length, 11);
  const numbers = WEAPONS.filter((w) => Number.isFinite(w.magazine) && pipCount(w.magazine) === null).map((w) => w.name);
  assert.deepEqual(numbers.sort(), ["Assault Rifle", "Burst Rifle", "Light Machine Gun", "Submachine Gun"]);
});

test("isLowAmmo: at or below 25% of the magazine rounded up, not when empty", () => {
  assert.equal(isLowAmmo(4, 12), false);
  assert.equal(isLowAmmo(3, 12), true);
  assert.equal(isLowAmmo(1, 12), true);
  assert.equal(isLowAmmo(0, 12), false);
  assert.equal(isLowAmmo(15, 60), true);
  assert.equal(isLowAmmo(16, 60), false);
  assert.equal(isLowAmmo(1, 5), true);
  assert.equal(isLowAmmo(2, 5), true);
  assert.equal(isLowAmmo(3, 5), false);
  assert.equal(isLowAmmo(1, 2), true);
});

test("isLowAmmo: one-round magazines and the knife are never low", () => {
  assert.equal(isLowAmmo(1, 1), false);
  assert.equal(isLowAmmo(Infinity, Infinity), false);
});

test("clockState: low only while running under 10 s, flagged at 0", () => {
  assert.equal(clockState(754_000, true), "running");
  assert.equal(clockState(754_000, false), "paused");
  assert.equal(clockState(9_999, true), "low");
  assert.equal(clockState(10_000, true), "running");
  assert.equal(clockState(7_400, false), "paused");
  assert.equal(clockState(0, true), "flagged");
  assert.equal(clockState(-5, false), "flagged");
});

test("formatMmSs and formatLowTime", () => {
  assert.equal(formatMmSs(754_000), "12:34");
  assert.equal(formatMmSs(0), "0:00");
  assert.equal(formatMmSs(-1), "0:00");
  assert.equal(formatMmSs(179_001), "3:00");
  assert.equal(formatLowTime(7_400), "0:07.4");
  assert.equal(formatLowTime(7_401), "0:07.5");
  assert.equal(formatLowTime(0), "0:00.0");
});

test("roundTimerLow covers the last 10 s only", () => {
  assert.equal(roundTimerLow(10_000), true);
  assert.equal(roundTimerLow(10_001), false);
  assert.equal(roundTimerLow(1), true);
  assert.equal(roundTimerLow(0), false);
});

test("ladderCell: reached below the tier, current on it, pending above", () => {
  assert.equal(ladderCell(2, 0), "reached");
  assert.equal(ladderCell(2, 2), "current");
  assert.equal(ladderCell(2, 3), "pending");
});
