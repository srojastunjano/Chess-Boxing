import { test } from "node:test";
import assert from "node:assert/strict";
import type { Player } from "../../types/index.js";
import { COVERS, type Vec2 } from "@chess-boxing/types/arena";
import { MAX_WEAPON_TIER, WEAPONS } from "@chess-boxing/types/weapons";
import { GunManager, type KillEvent, type ReloadEvent, type ShotEvent } from "../src/managers/GunManager.js";
import { spawnProjectiles, stepProjectile, type Projectile } from "../src/services/ProjectileService.js";

const mk = (id: string, weaponTier = 0): Player => ({ id, weaponTier, kills: 0, chessTimeMs: 0 });
const EAST = { x: 1, y: 0 };
const WEST = { x: -1, y: 0 };

const BLASTER = 2;
const BOOMERANG = 3;
const BURST = 7;
const GRENADE = 13;
const BAZOOKA = 14;

const TREE = COVERS.find((c) => c.kind === "tree" && c.x === 420 && c.y === 520)!; // 420..480 x 520..580
const MID_TREE = COVERS.find((c) => c.kind === "tree" && c.x === 470 && c.y === 300)!; // 470..526 x 300..356
const WALL = COVERS.find((c) => c.kind === "wall" && c.x === 400 && c.y === 220)!; // 400..428 x 220..380

function setup(tier: number, a: Vec2, b: Vec2) {
  const m = new GunManager();
  const pa = mk("a", tier);
  m.setPlayers(pa, mk("b"), a, b, 0);
  return { m, a: pa };
}

const bullet = (pos: Vec2, vel: Vec2, weaponTier: number, bouncesLeft = WEAPONS[weaponTier]!.bounces ?? 0): Projectile => ({
  id: 1,
  ownerId: "a",
  weaponTier,
  pos,
  vel,
  traveled: 0,
  bouncesLeft,
});

const heading = (p: Projectile): number => Math.atan2(p.vel.y, p.vel.x);
const near = (actual: number, expected: number, tol = 0.1): void =>
  assert.ok(Math.abs(actual - expected) <= tol, `${actual} not within ${tol} of ${expected}`);

// --- Bounce ---

test("spawnProjectiles: bounces left come from the weapon", () => {
  assert.equal(spawnProjectiles(BLASTER, { x: 0, y: 0 }, EAST, "a", 1)[0]!.bouncesLeft, 3);
  assert.equal(spawnProjectiles(0, { x: 0, y: 0 }, EAST, "a", 1)[0]!.bouncesLeft, 0);
});

test("Boing Blaster reflects off a wall and keeps flying with the rest of the step", () => {
  // 100 ms at 700 px/s = 70 px: 30 px to the wall at x=400, then 40 px back.
  const r = stepProjectile(bullet({ x: 370, y: 360 }, { x: 700, y: 0 }, BLASTER), 100, COVERS, []);
  assert.equal(r.end, undefined);
  near(r.projectile.pos.x, 360);
  near(r.projectile.pos.y, 360);
  assert.ok(r.projectile.vel.x < 0);
  assert.equal(r.projectile.bouncesLeft, 2);
  near(r.projectile.traveled, 70, 1e-6); // range keeps accumulating across bounces
});

test("a bounce reflects only the component along the face normal", () => {
  // Heading (400, 300) hits the wall's west face at (400, 362.5) after 75 ms; 25 ms remain: 10 px west, 7.5 px south.
  const r = stepProjectile(bullet({ x: 370, y: 340 }, { x: 400, y: 300 }, BLASTER), 100, COVERS, []);
  assert.equal(r.end, undefined);
  near(r.projectile.pos.x, 390);
  near(r.projectile.pos.y, 370);
  near(r.projectile.vel.x, -400, 1e-6);
  near(r.projectile.vel.y, 300, 1e-6);
});

test("hitting a wall corner reflects both components", () => {
  // (500, 500) from (370, 190) reaches the corner (400, 220) of the wall exactly.
  const r = stepProjectile(bullet({ x: 370, y: 190 }, { x: 500, y: 500 }, BLASTER), 100, COVERS, []);
  assert.equal(r.end, undefined);
  assert.ok(r.projectile.vel.x < 0 && r.projectile.vel.y < 0);
  assert.equal(r.projectile.bouncesLeft, 2);
});

test("Boing Blaster reflects off the arena edge, vertical and horizontal", () => {
  const west = stepProjectile(bullet({ x: 100, y: 180 }, { x: -700, y: 0 }, BLASTER), 200, [], []);
  assert.equal(west.end, undefined);
  near(west.projectile.pos.x, 40);
  assert.ok(west.projectile.vel.x > 0);
  assert.equal(west.projectile.bouncesLeft, 2);

  const north = stepProjectile(bullet({ x: 800, y: 100 }, { x: 0, y: -700 }, BLASTER), 200, [], []);
  assert.equal(north.end, undefined);
  near(north.projectile.pos.y, 40);
  assert.ok(north.projectile.vel.y > 0);
});

test("a bounced projectile in a corner of the arena reflects both axes", () => {
  const r = stepProjectile(bullet({ x: 20, y: 20 }, { x: -500, y: -500 }, BLASTER), 100, [], []);
  assert.equal(r.end, undefined);
  assert.ok(r.projectile.vel.x > 0 && r.projectile.vel.y > 0);
});

test("a Boing Blaster projectile dies once its bounces are used", () => {
  // Up 100 px to the edge (the only bounce), then 640 px down to the floor: it ends there.
  const r = stepProjectile(bullet({ x: 800, y: 100 }, { x: 0, y: -700 }, BLASTER, 1), 5000, [], []);
  assert.deepEqual(r.end, { kind: "edge" });
  near(r.projectile.pos.y, 640, 1e-6);
  assert.equal(r.projectile.bouncesLeft, 0);
  // With none left it dies on the very first wall.
  const dead = stepProjectile(bullet({ x: 370, y: 360 }, { x: 700, y: 0 }, BLASTER, 0), 100, COVERS, []);
  assert.deepEqual(dead.end, { kind: "cover", cover: WALL });
});

test("a bouncing projectile still ends at the end of its range", () => {
  const r = stepProjectile(bullet({ x: 800, y: 100 }, { x: 0, y: -700 }, BLASTER), 10_000, [], []);
  assert.deepEqual(r.end, { kind: "range" });
  near(r.projectile.traveled, WEAPONS[BLASTER]!.range, 1e-6);
});

test("weapons without bounces still die on walls and the edge", () => {
  const wall = stepProjectile(bullet({ x: 370, y: 360 }, { x: 900, y: 0 }, 0), 100, COVERS, []);
  assert.deepEqual(wall.end, { kind: "cover", cover: WALL });
  const edge = stepProjectile(bullet({ x: 100, y: 180 }, { x: -900, y: 0 }, 0), 1000, [], []);
  assert.deepEqual(edge.end, { kind: "edge" });
});

test("a tree absorbs a Boing Blaster shot: it is damaged and the shot does not bounce", () => {
  const r = stepProjectile(bullet({ x: 320, y: 550 }, { x: 700, y: 0 }, BLASTER), 1000, COVERS, []);
  assert.deepEqual(r.end, { kind: "cover", cover: TREE });

  const { m } = setup(BLASTER, { x: 320, y: 550 }, { x: 580, y: 550 });
  m.handleShot("a", EAST, 0, 1000);
  m.step(2500);
  assert.equal(m.coverState()[TREE.id], 40 - WEAPONS[BLASTER]!.damage);
  assert.equal(m.projectileStates().length, 0);
  assert.equal(m.getState("b")!.hp, 100);
});

test("a Boing Blaster shot can hit the target after bouncing off a wall", () => {
  // Heading (4, 3) from (370, 340) bounces off the wall at (400, 362.5) and passes through (320, 422.5).
  const { m } = setup(BLASTER, { x: 370, y: 340 }, { x: 320, y: 422.5 });
  assert.equal(m.handleShot("a", { x: 4, y: 3 }, 0, 1000), true);
  m.step(1000 + 800);
  assert.equal(m.getState("b")!.hp, 100 - WEAPONS[BLASTER]!.damage);
  assert.equal(m.projectileStates().length, 0);
});

// --- Curve ---

test("Boomerang heading turns at curveRadPerSec at constant speed", () => {
  const { curveRadPerSec, projectileSpeed } = WEAPONS[BOOMERANG]!;
  const p = bullet({ x: 800, y: 400 }, { x: projectileSpeed!, y: 0 }, BOOMERANG);
  const r = stepProjectile(p, 100, [], []);
  assert.equal(r.end, undefined);
  near(heading(r.projectile), curveRadPerSec! * 0.1, 1e-9);
  near(Math.hypot(r.projectile.vel.x, r.projectile.vel.y), projectileSpeed!, 1e-6);
  // Over many small steps the heading keeps turning at the same rate.
  let q = p;
  for (let i = 0; i < 30; i++) q = stepProjectile(q, 16, [], []).projectile;
  near(heading(q), curveRadPerSec! * 0.48, 1e-9);
});

test("Boomerang follows a circle of radius speed / turn rate, whatever the step size", () => {
  const { curveRadPerSec: w, projectileSpeed: v } = WEAPONS[BOOMERANG]!;
  const radius = v! / w!;
  const t = 0.5;
  const expected = { x: 800 + radius * Math.sin(w! * t), y: 400 + radius * (1 - Math.cos(w! * t)) };
  for (const dt of [500, 100, 20, 5]) {
    let p = bullet({ x: 800, y: 400 }, { x: v!, y: 0 }, BOOMERANG);
    for (let ms = 0; ms < 500; ms += dt) p = stepProjectile(p, dt, [], []).projectile;
    near(p.pos.x, expected.x);
    near(p.pos.y, expected.y);
  }
});

test("a curving projectile cannot pass through a wall", () => {
  // Starting west of the wall at x 400..428, the curved path (turning towards +y) meets its west face near y=260.
  for (const dt of [16, 50, 2000]) {
    let p = bullet({ x: 270, y: 200 }, { x: 600, y: 0 }, BOOMERANG);
    let end;
    for (let i = 0; i < 200 && !end; i++) {
      ({ projectile: p, end } = stepProjectile(p, dt, COVERS, []));
      assert.ok(p.pos.x <= 400 + 1e-6, `dt=${dt}`);
    }
    assert.deepEqual(end, { kind: "cover", cover: WALL }, `dt=${dt}`);
  }
});

test("a curving projectile can still hit a player", () => {
  const target = { id: "b", pos: { x: 800 + 100, y: 400 + 14 } };
  // After ~100 px of flight the heading has turned only ~0.3 rad: the path passes within 16 px of the target.
  const r = stepProjectile(bullet({ x: 800, y: 400 }, { x: 600, y: 0 }, BOOMERANG), 500, [], [target]);
  assert.deepEqual(r.end, { kind: "player", targetId: "b" });
});

// --- Burst ---

test("one Burst Rifle shot fires 3 projectiles 70 ms apart, each using a round", () => {
  const { m } = setup(BURST, { x: 500, y: 180 }, { x: 400, y: 400 });
  const shots: ShotEvent[] = [];
  m.on("shot", (e: ShotEvent) => shots.push(e));
  const speed = WEAPONS[BURST]!.projectileSpeed!;
  assert.equal(m.handleShot("a", WEST, 0, 1000), true);
  assert.equal(m.projectileStates().length, 1);
  assert.equal(m.getState("a")!.ammo, 23);

  m.step(1069);
  assert.equal(m.projectileStates().length, 1);
  m.step(1070);
  assert.equal(m.projectileStates().length, 2);
  assert.equal(m.getState("a")!.ammo, 22);

  m.step(1210);
  const xs = m.projectileStates().map((p) => p.x);
  assert.equal(xs.length, 3);
  assert.equal(m.getState("a")!.ammo, 21);
  near(xs[1]! - xs[0]!, (speed * 70) / 1000, 1e-6);
  near(xs[2]! - xs[1]!, (speed * 70) / 1000, 1e-6);

  m.step(1300);
  assert.equal(m.projectileStates().length, 3);
  assert.equal(shots.length, 3);
  assert.equal(m.getState("a")!.ammo, 21);
});

test("a burst is gated by the fire interval like any shot", () => {
  const { m } = setup(BURST, { x: 200, y: 180 }, { x: 400, y: 400 });
  assert.equal(m.handleShot("a", EAST, 0, 1000), true);
  assert.equal(m.handleShot("a", EAST, 0, 1200), false);
  assert.equal(m.handleShot("a", EAST, 0, 1250), true);
  m.step(1500);
  assert.equal(m.getState("a")!.ammo, 24 - 6);
});

test("a magazine that runs out mid-burst drops the remaining rounds and reloads", () => {
  const { m } = setup(BURST, { x: 500, y: 180 }, { x: 400, y: 400 });
  const reloads: ReloadEvent[] = [];
  m.on("reload", (e: ReloadEvent) => reloads.push(e));
  m.getState("a")!.ammo = 2;
  m.handleShot("a", WEST, 0, 1000);
  m.step(1300);
  assert.equal(m.projectileStates().length, 2);
  assert.equal(m.getState("a")!.ammo, 0);
  assert.equal(m.getState("a")!.reloading, true);
  assert.equal(reloads.length, 1);

  const last = setup(BURST, { x: 500, y: 180 }, { x: 400, y: 400 }).m;
  last.getState("a")!.ammo = 1;
  last.handleShot("a", WEST, 0, 1000);
  last.step(1300);
  assert.equal(last.projectileStates().length, 1);
});

test("pending burst rounds wait out a freeze instead of firing all at once", () => {
  const { m } = setup(BURST, { x: 200, y: 180 }, { x: 400, y: 400 });
  m.handleShot("a", EAST, 0, 1000);
  m.step(1030);
  m.stop();
  m.start(5030); // frozen for 4 s
  m.step(5069);
  assert.equal(m.projectileStates().length, 1);
  m.step(5070);
  assert.equal(m.projectileStates().length, 2);
  m.stop();
});

test("a kill mid-burst cancels the rest of the burst", () => {
  const { m, a } = setup(BURST, { x: 200, y: 180 }, { x: 230, y: 180 });
  m.getState("b")!.hp = 10;
  m.handleShot("a", EAST, 100, 1000); // 120 px of catch-up flight reaches b at once
  assert.equal(a.weaponTier, BURST + 1);
  m.step(1500);
  assert.equal(m.projectileStates().length, 0);
  assert.equal(m.getState("b")!.hp, 100);
});

// --- Splash ---

const hpOf = (m: GunManager, id: string): number => m.getState(id)!.hp;

test("a grenade that hits a wall near the opponent damages them, not the shooter", () => {
  // Impact at (400, 360); the shooter stands 10 px from the wall, the opponent 51 px from the impact.
  const { m } = setup(GRENADE, { x: 390, y: 360 }, { x: 390, y: 410 });
  m.handleShot("a", EAST, 0, 1000);
  m.step(1500);
  assert.equal(hpOf(m, "b"), 100 - WEAPONS[GRENADE]!.damage);
  assert.equal(hpOf(m, "a"), 100);
  assert.equal(m.projectileStates().length, 0);
  assert.equal(m.coverState()[WALL.id], undefined);
});

test("a grenade does not damage the opponent beyond splash radius + player radius", () => {
  // 90 + 16 = 106 px from the impact point (400, 360): b at 114 px is safe, b at 103 px is hit.
  const far = setup(GRENADE, { x: 360, y: 360 }, { x: 370, y: 360 + 110 });
  far.m.handleShot("a", EAST, 0, 1000);
  far.m.step(2000);
  assert.equal(hpOf(far.m, "b"), 100);
  const close = setup(GRENADE, { x: 360, y: 360 }, { x: 370, y: 360 + 98 });
  close.m.handleShot("a", EAST, 0, 1000);
  close.m.step(2000);
  assert.equal(hpOf(close.m, "b"), 65);
});

test("a grenade splash damages a tree in radius once", () => {
  // Impact on the wall at (400, 330); the tree's nearest point (470, 330) is 70 px away.
  const { m } = setup(GRENADE, { x: 360, y: 330 }, { x: 1000, y: 600 });
  m.handleShot("a", EAST, 0, 1000);
  m.step(2000);
  assert.equal(m.coverState()[MID_TREE.id], 40 - WEAPONS[GRENADE]!.damage);
  assert.equal(hpOf(m, "b"), 100);
});

test("a grenade that hits a tree directly damages it once", () => {
  const { m } = setup(GRENADE, { x: 320, y: 550 }, { x: 1000, y: 600 });
  m.handleShot("a", EAST, 0, 1000);
  m.step(2000);
  assert.equal(m.coverState()[TREE.id], 5);
});

test("a wall between the impact and the opponent blocks splash", () => {
  // Impact at (400, 360); b is 51 px away but behind the wall (x 400..428).
  const { m } = setup(GRENADE, { x: 360, y: 360 }, { x: 450, y: 370 });
  m.handleShot("a", EAST, 0, 1000);
  m.step(1500);
  assert.equal(hpOf(m, "b"), 100);
});

test("a grenade that hits the opponent directly damages them once, not direct plus splash", () => {
  const { m } = setup(GRENADE, { x: 200, y: 180 }, { x: 400, y: 180 });
  m.handleShot("a", EAST, 0, 1000);
  m.step(1600);
  assert.equal(hpOf(m, "b"), 65);
  assert.equal(hpOf(m, "a"), 100);
});

test("splash happens when the projectile reaches the end of its range too", () => {
  // Grenade range 800 px: it explodes at (400, 620), 80 px from b and not in b's flight path.
  const { m } = setup(GRENADE, { x: 1200, y: 620 }, { x: 400, y: 540 });
  m.handleShot("a", WEST, 0, 1000);
  m.step(3000);
  assert.equal(hpOf(m, "b"), 65);
});

test("splash does not hurt an opponent protected in its own base", () => {
  // The grenade flies through b in its P1 base (within its first 10 s) and explodes on the edge at (0, 620).
  const { m } = setup(GRENADE, { x: 200, y: 620 }, { x: 30, y: 620 });
  m.handleShot("a", WEST, 0, 1000);
  m.step(2000);
  assert.equal(hpOf(m, "b"), 100);
});

test("the Bazooka's smaller blast reaches 66 px but not 70", () => {
  const near_ = setup(BAZOOKA, { x: 360, y: 360 }, { x: 390, y: 390 }); // ~32 px from the impact
  near_.m.handleShot("a", EAST, 0, 1000);
  near_.m.step(2000);
  assert.equal(hpOf(near_.m, "b"), 40);
  const far = setup(BAZOOKA, { x: 360, y: 360 }, { x: 390, y: 430 }); // ~76 px from the impact
  far.m.handleShot("a", EAST, 0, 1000);
  far.m.step(2000);
  assert.equal(hpOf(far.m, "b"), 100);
});

test("a splash kill advances the owner's tier and never wins the match", () => {
  const { m, a } = setup(GRENADE, { x: 360, y: 360 }, { x: 390, y: 410 });
  const kills: KillEvent[] = [];
  m.on("kill", (e: KillEvent) => kills.push(e));
  m.getState("b")!.hp = 30;
  m.handleShot("a", EAST, 0, 1000);
  m.step(1500);
  assert.equal(kills.length, 1);
  assert.equal(kills[0]!.win, false);
  assert.equal(a.weaponTier, GRENADE + 1);
  assert.equal(a.kills, 1);
  assert.equal(hpOf(m, "b"), 100);

  const knife = setup(GRENADE, { x: 360, y: 360 }, { x: 390, y: 410 });
  const knifeKills: KillEvent[] = [];
  knife.m.on("kill", (e: KillEvent) => knifeKills.push(e));
  knife.m.handleShot("a", EAST, 0, 1000);
  knife.a.weaponTier = MAX_WEAPON_TIER;
  knife.m.getState("b")!.hp = 30;
  knife.m.step(1500);
  assert.equal(knifeKills.length, 1);
  assert.equal(knifeKills[0]!.win, false);
  assert.notEqual(knife.m.handleMove("a", { x: 370, y: 360 }, 1600), undefined);
});
