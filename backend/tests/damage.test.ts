import { test } from "node:test";
import assert from "node:assert/strict";
import type { Player } from "../../types/index.js";
import {
  MAX_WEAPON_TIER,
  WEAPONS,
  applyDamage,
  initializeGame,
  knifeHits,
} from "../src/services/GunGameService.js";
import { BASE_PROTECTION_MS, P1_SPAWN, P2_SPAWN, type Vec2 } from "@chess-boxing/types/arena";
import { GunManager, type GunSnapshot, type HitEvent, type KillEvent } from "../src/managers/GunManager.js";

const mk = (id: string): Player => ({ id, weaponTier: 0, kills: 0, chessTimeMs: 0 });

test("applyDamage subtracts, clamps at 0, and reports death", () => {
  const { p1 } = initializeGame({ x: 0, y: 0 }, { x: 1, y: 1 });
  assert.equal(applyDamage(p1, 30), false);
  assert.equal(p1.hp, 70);
  assert.equal(applyDamage(p1, 69), false);
  assert.equal(p1.hp, 1);
  assert.equal(applyDamage(p1, 50), true);
  assert.equal(p1.hp, 0);
  const { p2 } = initializeGame({ x: 0, y: 0 }, { x: 1, y: 1 });
  assert.equal(applyDamage(p2, Infinity), true);
  assert.equal(p2.hp, 0);
});

test("pistol hit leaves 90 HP with no kill or advance; enough hits kill and respawn the victim", () => {
  const m = new GunManager();
  const a = mk("a");
  const b = mk("b");
  m.setPlayers(a, b, { x: 200, y: 180 }, { x: 400, y: 180 }, 0);
  const hits: HitEvent[] = [];
  const kills: KillEvent[] = [];
  m.on("hit", (e: HitEvent) => hits.push(e));
  m.on("kill", (e: KillEvent) => kills.push(e));

  assert.equal(m.handleShot("a", { x: 1, y: 0 }, 0, 10), true);
  m.step(500); // the pistol round takes ~220 ms to cross the 200 px gap
  assert.equal(m.getState("b")!.hp, 90);
  assert.deepEqual(hits, [{ shooterId: "a", victimId: "b", damage: 10, hp: 90 }]);
  assert.equal(kills.length, 0);
  assert.equal(a.weaponTier, 0);
  assert.equal(a.kills, 0);
  assert.equal(m.getState("b")!.alive, true);

  for (let i = 0; i < 8; i++) {
    m.handleShot("a", { x: 1, y: 0 }, 0, 1000 + i * 1000);
    m.step(1500 + i * 1000);
  }
  assert.equal(m.getState("b")!.hp, 10);
  assert.equal(kills.length, 0);

  assert.equal(m.handleShot("a", { x: 1, y: 0 }, 0, 10_000), true);
  m.step(10_500);
  assert.equal(kills.length, 1);
  assert.equal(hits.length, 9);
  assert.equal(kills[0]!.win, false);
  assert.equal(a.weaponTier, 1);
  assert.equal(a.kills, 1);
  assert.equal(m.getState("b")!.hp, 100);
  assert.equal(m.getState("b")!.alive, true);
  assert.deepEqual(m.getState("b")!.position, { x: 400, y: 180 });
});

test("knife kill is instant at full HP and wins", () => {
  const m = new GunManager();
  const a = mk("a");
  const b = mk("b");
  m.setPlayers(a, b, { x: 200, y: 180 }, { x: 230, y: 180 }, 0);
  a.weaponTier = MAX_WEAPON_TIER;
  const kills: KillEvent[] = [];
  m.on("kill", (e: KillEvent) => kills.push(e));
  assert.equal(m.handleShot("a", { x: 1, y: 0 }, 0, 10), true);
  assert.equal(kills.length, 1);
  assert.equal(kills[0]!.win, true);
  assert.equal(m.getState("b")!.hp, 0);
});

test("knife misses when the target is out of reach", () => {
  const m = new GunManager();
  const a = mk("a");
  m.setPlayers(a, mk("b"), { x: 200, y: 180 }, { x: 400, y: 180 }, 0);
  a.weaponTier = MAX_WEAPON_TIER;
  assert.equal(m.handleShot("a", { x: 1, y: 0 }, 0, 10), false);
  assert.equal(m.getState("b")!.hp, 100);
});

test("knifeHits respects reach, facing angle, spawn protection and cover", () => {
  const reach = WEAPONS[MAX_WEAPON_TIER]!.range + 16;
  const at = { x: 200, y: 180 };
  assert.equal(knifeHits(at, { x: 1, y: 0 }, { x: 200 + reach, y: 180 }), true);
  assert.equal(knifeHits(at, { x: 1, y: 0 }, { x: 200 + reach + 1, y: 180 }), false);
  // facing: 45 degrees off is inside the half-angle, 90 and 180 are outside
  assert.equal(knifeHits(at, { x: 1, y: 1 }, { x: 230, y: 180 }), true);
  assert.equal(knifeHits(at, { x: 0, y: 1 }, { x: 230, y: 180 }), false);
  assert.equal(knifeHits(at, { x: -1, y: 0 }, { x: 230, y: 180 }), false);
  // target protected inside its own base (P1 corner); once protection ends, or in another corner, it is hit
  const p1Base = { x: 40, y: 600 };
  assert.equal(knifeHits({ x: 60, y: 620 }, { x: -1, y: 0 }, { x: 30, y: 620 }, undefined, p1Base), false);
  assert.equal(knifeHits({ x: 60, y: 620 }, { x: -1, y: 0 }, { x: 30, y: 620 }), true);
  assert.equal(knifeHits({ x: 1220, y: 620 }, { x: 1, y: 0 }, { x: 1250, y: 620 }, undefined, p1Base), true);
  // cover between them (wall at x 400..428, y 220..380)
  assert.equal(knifeHits({ x: 390, y: 360 }, { x: 1, y: 0 }, { x: 435, y: 360 }), false);
  assert.equal(knifeHits({ x: 390, y: 360 }, { x: 1, y: 0 }, { x: 410, y: 360 }, []), true);
});

// Spawn protection: immune only inside your own base square, only for BASE_PROTECTION_MS of gun time after a spawn.
const WEST = { x: -1, y: 0 };
const EAST = { x: 1, y: 0 };
const GRENADE = 13;

/** a shoots at b; b's base is `bBase` (default P1) and b is teleported to `bAt`. */
function duel(aAt: Vec2, bAt: Vec2, aTier = 0, bBase: Vec2 = P1_SPAWN) {
  const m = new GunManager();
  const a = mk("a");
  a.weaponTier = aTier;
  m.setPlayers(a, mk("b"), P2_SPAWN, bBase, 0);
  m.getState("a")!.position = { ...aAt };
  m.getState("b")!.position = { ...bAt };
  return m;
}
const hpOf = (m: GunManager) => m.getState("b")!.hp;

test("inside their own base within 10 s, a player takes no projectile, knife or splash damage", () => {
  const p = duel({ x: 110, y: 620 }, { x: 30, y: 620 });
  p.handleShot("a", WEST, 0, 1000);
  p.step(1500);
  assert.equal(hpOf(p), 100);

  const k = duel({ x: 50, y: 620 }, { x: 30, y: 620 }, MAX_WEAPON_TIER);
  assert.equal(k.handleShot("a", WEST, 0, 9999), false);
  assert.equal(hpOf(k), 100);

  const s = duel({ x: 200, y: 620 }, { x: 30, y: 620 }, GRENADE); // explodes on the edge at (0, 620), 30 px from b
  s.handleShot("a", WEST, 0, 1000);
  s.step(2000);
  assert.equal(hpOf(s), 100);
});

test("inside their own base after 10 s of gun time, a player takes damage", () => {
  const p = duel({ x: 110, y: 620 }, { x: 30, y: 620 });
  p.handleShot("a", WEST, 0, 10_000);
  p.step(10_500);
  assert.equal(hpOf(p), 90);

  const k = duel({ x: 50, y: 620 }, { x: 30, y: 620 }, MAX_WEAPON_TIER);
  assert.equal(k.handleShot("a", WEST, 0, 10_000), true);
  assert.equal(hpOf(k), 0);

  const s = duel({ x: 200, y: 620 }, { x: 30, y: 620 }, GRENADE);
  s.handleShot("a", WEST, 0, 10_000);
  s.step(11_000);
  assert.equal(hpOf(s), 65);
});

test("a neutral corner gives no protection, even right after a spawn", () => {
  for (const corner of [{ x: 30, y: 20 }, { x: 1250, y: 620 }]) {
    const east = corner.x > 640;
    const aAt = { x: corner.x + (east ? -80 : 80), y: corner.y };
    const aim = east ? EAST : WEST;
    const p = duel(aAt, corner);
    p.handleShot("a", aim, 0, 1000);
    p.step(1500);
    assert.equal(hpOf(p), 90);
    const k = duel({ x: corner.x + (east ? -20 : 20), y: corner.y }, corner, MAX_WEAPON_TIER);
    assert.equal(k.handleShot("a", aim, 0, 1000), true);
  }
});

test("standing in the opponent's base gives no protection", () => {
  const m = duel({ x: 1150, y: 30 }, { x: 1230, y: 30 }); // b is in a's base (P2 corner)
  m.handleShot("a", EAST, 0, 1000);
  m.step(1500);
  assert.equal(hpOf(m), 90);
});

test("a respawn restarts the 10 s window", () => {
  const m = duel({ x: 110, y: 600 }, { ...P1_SPAWN });
  m.getState("b")!.hp = 10;
  m.handleShot("a", WEST, 0, 20_000); // window long over: the kill lands and b respawns at 20_500
  m.step(20_500);
  assert.equal(hpOf(m), 100);
  m.getState("a")!.position = { x: 110, y: 600 };
  m.handleShot("a", WEST, 0, 25_000);
  m.step(25_500);
  assert.equal(hpOf(m), 100); // 5 s after the respawn: protected
  m.handleShot("a", WEST, 0, 31_000);
  m.step(31_500);
  assert.equal(hpOf(m), 88); // 10.5 s after the respawn: the revolver hits
});

test("time frozen between stop() and start() does not use up the window", () => {
  const m = duel({ x: 110, y: 620 }, { x: 30, y: 620 });
  m.step(4000); // 4 s of gun time
  m.stop();
  m.start(100_000); // 96 s of chess
  m.stop();
  m.handleShot("a", WEST, 0, 105_000); // 4 + 5 = 9 s of gun time
  m.step(105_500);
  assert.equal(hpOf(m), 100);
  m.handleShot("a", WEST, 0, 106_500); // 10.5 s of gun time
  m.step(107_000);
  assert.equal(hpOf(m), 90);
});

test("the snapshot's protectionMs counts down from 10 s to 0 wherever the player stands", () => {
  const m = new GunManager();
  m.setPlayers(mk("a"), mk("b"), P1_SPAWN, P2_SPAWN, 0);
  const seen: Record<string, number>[] = [];
  m.on("state", (s: GunSnapshot) => seen.push({ a: s.players.a!.protectionMs, b: s.players.b!.protectionMs }));
  assert.equal(m.getState("a")!.protectionMs, BASE_PROTECTION_MS);
  m.getState("b")!.position = { x: 640, y: 320 }; // out of base: the window still counts down
  for (const t of [0, 4000, 10_000, 15_000]) m.tick(t);
  assert.deepEqual(seen, [
    { a: 10_000, b: 10_000 },
    { a: 6000, b: 6000 },
    { a: 0, b: 0 },
    { a: 0, b: 0 },
  ]);
});
