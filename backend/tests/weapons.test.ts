import { test } from "node:test";
import assert from "node:assert/strict";
import { ARENA_HEIGHT, ARENA_WIDTH } from "@chess-boxing/types/arena";
import { MAX_WEAPON_TIER, WEAPONS, type Weapon } from "@chess-boxing/types/weapons";
import * as gun from "../src/services/GunGameService.js";

const byName = (name: string): Weapon => {
  const w = WEAPONS.find((x) => x.name === name);
  assert.ok(w, `missing weapon ${name}`);
  return w;
};
const only = (pred: (w: Weapon) => boolean): string[] => WEAPONS.filter(pred).map((w) => w.name);

test("ladder order, pieces, kinds and damage", () => {
  const expected = [
    ["Pistol", "pawn", "projectile", 10],
    ["Revolver", "pawn", "projectile", 12],
    ["Boing Blaster", "pawn", "projectile", 8],
    ["Boomerang Gun", "pawn", "projectile", 10],
    ["Submachine Gun", "pawn", "projectile", 8],
    ["Pump Shotgun", "pawn", "projectile", 14],
    ["Double-Barrel Shotgun", "pawn", "projectile", 10],
    ["Burst Rifle", "pawn", "projectile", 15],
    ["Assault Rifle", "knight", "projectile", 25],
    ["Marksman Rifle", "knight", "projectile", 25],
    ["Light Machine Gun", "bishop", "projectile", 20],
    ["Sniper Rifle", "bishop", "projectile", 40],
    ["Laser Gun", "rook", "hitscan", 12],
    ["Grenade Launcher", "rook", "projectile", 35],
    ["Bazooka", "queen", "projectile", 60],
    ["Knife", "king", "melee", Infinity],
  ];
  assert.deepEqual(
    WEAPONS.map((w) => [w.name, w.piece, w.kind, w.damage]),
    expected,
  );
});

test("16 unique names, piece counts 8/2/2/2/1/1, MAX_WEAPON_TIER 15", () => {
  assert.equal(WEAPONS.length, 16);
  assert.equal(new Set(WEAPONS.map((w) => w.name)).size, 16);
  const count = (p: string) => WEAPONS.filter((w) => w.piece === p).length;
  assert.deepEqual(
    ["pawn", "knight", "bishop", "rook", "queen", "king"].map(count),
    [8, 2, 2, 2, 1, 1],
  );
  assert.equal(MAX_WEAPON_TIER, 15);
});

test("GunGameService re-exports the shared table", () => {
  assert.equal(gun.WEAPONS, WEAPONS);
  assert.equal(gun.MAX_WEAPON_TIER, MAX_WEAPON_TIER);
});

test("Boing Blaster is the only bouncer", () => {
  assert.deepEqual(only((w) => (w.bounces ?? 0) > 0), ["Boing Blaster"]);
});

test("Boomerang Gun is the only curving weapon", () => {
  assert.deepEqual(only((w) => !!w.curveRadPerSec), ["Boomerang Gun"]);
});

test("Submachine Gun has the highest projectile speed and a short fire interval", () => {
  const smg = byName("Submachine Gun");
  for (const w of WEAPONS) {
    if (w !== smg && w.kind === "projectile") assert.ok(smg.projectileSpeed! > w.projectileSpeed!, w.name);
  }
  assert.ok(smg.fireIntervalMs <= 100);
  assert.equal(Math.min(...WEAPONS.map((w) => w.fireIntervalMs)), smg.fireIntervalMs);
});

test("Double-Barrel Shotgun fires 3 spread pellets", () => {
  const w = byName("Double-Barrel Shotgun");
  assert.equal(w.pellets, 3);
  assert.ok(w.spreadRad! > 0);
});

test("Revolver reloads more often than the Pistol", () => {
  assert.equal(byName("Revolver").magazine, 6);
  assert.ok(byName("Revolver").magazine < byName("Pistol").magazine);
});

test("only Grenade Launcher and Bazooka have splash; Bazooka's is small", () => {
  assert.deepEqual(only((w) => (w.splashRadius ?? 0) > 0), ["Grenade Launcher", "Bazooka"]);
  assert.ok(byName("Bazooka").splashRadius! <= 60);
});

test("Laser Gun is the only hitscan; Knife the only melee with short reach", () => {
  assert.deepEqual(only((w) => w.kind === "hitscan"), ["Laser Gun"]);
  assert.deepEqual(only((w) => w.kind === "melee"), ["Knife"]);
  const knife = byName("Knife");
  assert.ok(knife.range <= 48);
  assert.equal(knife.magazine, Infinity);
  assert.equal(knife.damage, Infinity);
});

test("projectile weapons have positive speed; Bazooka is the slowest", () => {
  const projectiles = WEAPONS.filter((w) => w.kind === "projectile");
  for (const w of projectiles) assert.ok(w.projectileSpeed! > 0, w.name);
  const bazooka = byName("Bazooka");
  for (const w of projectiles) {
    if (w !== bazooka) assert.ok(bazooka.projectileSpeed! < w.projectileSpeed!, w.name);
  }
});

test("Burst Rifle is the only burst weapon: 3 rounds 70 ms apart, and a burst fits inside its fire interval", () => {
  assert.deepEqual(only((w) => w.burstCount !== undefined || w.burstIntervalMs !== undefined), ["Burst Rifle"]);
  const w = byName("Burst Rifle");
  assert.equal(w.burstCount, 3);
  assert.equal(w.burstIntervalMs, 70);
  assert.ok(w.fireIntervalMs >= (w.burstCount! - 1) * w.burstIntervalMs!);
  assert.ok(w.magazine >= w.burstCount!);
});

test("every non-melee weapon range is shorter than the arena diagonal, except the bouncing Boing Blaster", () => {
  const diagonal = Math.hypot(ARENA_WIDTH, ARENA_HEIGHT);
  for (const w of WEAPONS) {
    if (w.kind === "melee" || w.bounces !== undefined) continue;
    assert.ok(w.range < diagonal, `${w.name} range ${w.range} >= diagonal ${diagonal}`);
  }
});
