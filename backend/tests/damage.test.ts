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
import { GunManager, type HitEvent, type KillEvent } from "../src/managers/GunManager.js";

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
  m.setPlayers(a, b, { x: 200, y: 250 }, { x: 400, y: 250 }, 0);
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
  assert.deepEqual(m.getState("b")!.position, { x: 400, y: 250 });
});

test("knife kill is instant at full HP and wins", () => {
  const m = new GunManager();
  const a = mk("a");
  const b = mk("b");
  m.setPlayers(a, b, { x: 200, y: 250 }, { x: 230, y: 250 }, 0);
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
  m.setPlayers(a, mk("b"), { x: 200, y: 250 }, { x: 400, y: 250 }, 0);
  a.weaponTier = MAX_WEAPON_TIER;
  assert.equal(m.handleShot("a", { x: 1, y: 0 }, 0, 10), false);
  assert.equal(m.getState("b")!.hp, 100);
});

test("knifeHits respects reach, facing angle, safe zone and cover", () => {
  const reach = WEAPONS[MAX_WEAPON_TIER]!.range + 16;
  const at = { x: 200, y: 250 };
  assert.equal(knifeHits(at, { x: 1, y: 0 }, { x: 200 + reach, y: 250 }), true);
  assert.equal(knifeHits(at, { x: 1, y: 0 }, { x: 200 + reach + 1, y: 250 }), false);
  // facing: 45 degrees off is inside the half-angle, 90 and 180 are outside
  assert.equal(knifeHits(at, { x: 1, y: 1 }, { x: 230, y: 250 }), true);
  assert.equal(knifeHits(at, { x: 0, y: 1 }, { x: 230, y: 250 }), false);
  assert.equal(knifeHits(at, { x: -1, y: 0 }, { x: 230, y: 250 }), false);
  // target in the P1 corner safe zone
  assert.equal(knifeHits({ x: 60, y: 760 }, { x: -1, y: 0 }, { x: 30, y: 760 }), false);
  // cover between them (wall at x 330..362, y 300..500)
  assert.equal(knifeHits({ x: 320, y: 420 }, { x: 1, y: 0 }, { x: 345 + 20, y: 420 }), false);
  assert.equal(knifeHits({ x: 320, y: 420 }, { x: 1, y: 0 }, { x: 340, y: 420 }, []), true);
});
