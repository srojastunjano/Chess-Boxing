import { test } from "node:test";
import assert from "node:assert/strict";
import type { Player } from "../../types/index.js";
import {
  MAX_SPEED,
  MAX_WEAPON_TIER,
  WEAPONS,
  advanceWeapon,
  bindPlayer,
  initializeGame,
  processShot,
  respawnPlayer,
  validateMove,
  type PositionSample,
} from "../src/services/GunGameService.js";
import { GunManager } from "../src/managers/GunManager.js";

const mk = (id: string): Player => ({ id, weaponTier: 0, kills: 0, chessTimeMs: 0 });

test("initializeGame returns fresh states at bases", () => {
  const { p1, p2 } = initializeGame({ x: 20, y: 20 }, { x: 780, y: 580 });
  assert.deepEqual(p1, { position: { x: 20, y: 20 }, weaponTier: 0, killCount: 0, alive: true, hp: 100, ammo: 12, reloading: false, protectionMs: 10_000 });
  assert.deepEqual(p2.position, { x: 780, y: 580 });
});

test("valid shot hits target on the ray", () => {
  const r = processShot(mk("a"), 0, { x: 400, y: 180 }, { shooterPos: { x: 200, y: 180 }, aim: { x: 1, y: 0 }, now: 1000 });
  assert.equal(r.hit, true);
});

test("miss when aim is off target or behind shooter", () => {
  const base = { shooterPos: { x: 200, y: 180 }, now: 1000 };
  assert.equal(processShot(mk("a"), 0, { x: 400, y: 180 }, { ...base, aim: { x: 0, y: 1 } }).hit, false);
  assert.equal(processShot(mk("a"), 0, { x: 400, y: 180 }, { ...base, aim: { x: -1, y: 0 } }).hit, false);
});

test("no hit on a target inside its own protected base, a hit once unprotected or elsewhere", () => {
  const ctx = { shooterPos: { x: 200, y: 20 }, aim: { x: -1, y: 0 }, now: 1 };
  const base = { x: 40, y: 40 };
  assert.equal(processShot(mk("a"), 0, { x: 20, y: 20 }, { ...ctx, protectedBase: base }).hit, false);
  assert.equal(processShot(mk("a"), 0, { x: 20, y: 20 }, ctx).hit, true);
  assert.equal(processShot(mk("a"), 0, { x: 20, y: 20 }, { ...ctx, protectedBase: { x: 1240, y: 600 } }).hit, true);
});

test("validateMove clamps speed and arena", () => {
  const p = validateMove({ x: 100, y: 50 }, { x: 500, y: 50 }, 100);
  assert.ok(Math.abs(p.x - 130) < 1e-9);
  assert.deepEqual(validateMove({ x: 20, y: 20 }, { x: -50, y: -50 }, 10000), { x: 16, y: 16 });
  // walking into cover stops at its edge (wall at x 400..428, y 220..380)
  const w = validateMove({ x: 360, y: 360 }, { x: 470, y: 360 }, 1000);
  assert.ok(w.x <= 400 - 16 + 1e-9 && w.x > 360);
});

test("validateMove does not bank idle time as movement budget", () => {
  const p = validateMove({ x: 100, y: 50 }, { x: 500, y: 50 }, 3_600_000);
  assert.ok(Math.abs(p.x - (100 + MAX_SPEED * 0.25)) < 1e-9);
});

test("weapon advances, caps at knife, kills count", () => {
  const p = mk("w");
  const { p1 } = initializeGame({ x: 0, y: 0 }, { x: 1, y: 1 });
  bindPlayer(p, p1, { x: 0, y: 0 });
  advanceWeapon(p);
  assert.equal(p.weaponTier, 1);
  assert.equal(p1.weaponTier, 1);
  assert.equal(p1.killCount, 1);
  p.weaponTier = MAX_WEAPON_TIER;
  advanceWeapon(p);
  assert.equal(p.weaponTier, MAX_WEAPON_TIER);
  assert.equal(p.kills, 2);
});

test("ladder is 16 weapons over the chess pieces, ending in the king's knife", () => {
  assert.equal(WEAPONS.length, 16);
  assert.equal(MAX_WEAPON_TIER, 15);
  const count = (piece: string) => WEAPONS.filter((w) => w.piece === piece).length;
  assert.deepEqual(
    ["pawn", "knight", "bishop", "rook", "queen", "king"].map(count),
    [8, 2, 2, 2, 1, 1],
  );
  assert.equal(WEAPONS[0]!.name, "Pistol");
  assert.equal(WEAPONS[MAX_WEAPON_TIER]!.name, "Knife");
  assert.equal(new Set(WEAPONS.map((w) => w.name)).size, 16);
});

test("respawn returns to base keeping tier and kills", () => {
  const p = mk("r");
  p.weaponTier = 5;
  p.kills = 5;
  const { p1 } = initializeGame({ x: 20, y: 20 }, { x: 1, y: 1 });
  bindPlayer(p, p1, { x: 20, y: 20 });
  p1.position = { x: 300, y: 300 };
  p1.alive = false;
  p1.hp = 0;
  respawnPlayer(p);
  assert.deepEqual(p1.position, { x: 20, y: 20 });
  assert.equal(p1.alive, true);
  assert.equal(p1.hp, 100);
  assert.equal(p.weaponTier, 5);
  assert.equal(p.kills, 5);
});

// Target moves 160 -> 460 along x=30 at 600px/s (open ground west of the base ruin); shot arrives at t=500.
const history: PositionSample[] = [
  { t: 0, pos: { x: 30, y: 160 } },
  { t: 500, pos: { x: 30, y: 460 } },
];
for (const latency of [50, 100, 150]) {
  test(`lag compensation rewinds ${latency}ms`, () => {
    const shooterPos = { x: 250, y: 390 };
    const rewoundY = 460 - 0.6 * latency;
    const aim = { x: -220, y: rewoundY - 390 };
    const withComp = processShot(mk("a"), latency, { x: 30, y: 460 }, { shooterPos, aim, history, now: 500 });
    assert.equal(withComp.hit, true);
    assert.ok(Math.abs((withComp.targetAtShotTime?.y ?? 0) - rewoundY) < 1e-9);
    const noComp = processShot(mk("a"), 0, { x: 30, y: 460 }, { shooterPos, aim, history, now: 500 });
    assert.equal(noComp.hit, false);
  });
}

test("GunManager emits shot, kill, respawn, state; knife kill wins", () => {
  const m = new GunManager();
  const a = mk("a");
  const b = mk("b");
  m.setPlayers(a, b, { x: 200, y: 180 }, { x: 400, y: 180 }, 0);
  m.getState("b")!.hp = 10; // one pistol hit kills
  const events: string[] = [];
  let win: boolean | undefined;
  for (const e of ["shot", "kill", "respawn", "state"]) m.on(e, (ev: unknown) => {
    events.push(e);
    if (e === "kill") win = (ev as { win: boolean }).win;
  });
  assert.equal(m.handleShot("a", { x: 1, y: 0 }, 0, 10), true);
  m.step(500); // the pistol round crosses the 200 px gap
  assert.deepEqual(events, ["shot", "kill", "respawn"]);
  assert.equal(a.weaponTier, 1);
  assert.equal(a.kills, 1);
  assert.deepEqual(m.getState("b")?.position, { x: 400, y: 180 });
  assert.equal(m.getState("b")?.hp, 100);
  m.tick(20);
  assert.equal(events.at(-1), "state");
  // knife win
  m.setPlayers(a, b, { x: 200, y: 180 }, { x: 230, y: 180 }, 0);
  a.weaponTier = MAX_WEAPON_TIER;
  m.handleShot("a", { x: 1, y: 0 }, 0, 10);
  assert.equal(win, true);
});

test("cover blocks a shot that would otherwise hit; clear line of sight hits", () => {
  // Wall at x 400..428, y 220..380 sits between these two points on y = 360.
  const blocked = processShot(mk("a"), 0, { x: 450, y: 360 }, { shooterPos: { x: 360, y: 360 }, aim: { x: 1, y: 0 }, now: 1 });
  assert.equal(blocked.hit, false);
  const clear = processShot(mk("a"), 0, { x: 400, y: 180 }, { shooterPos: { x: 200, y: 180 }, aim: { x: 1, y: 0 }, now: 1 });
  assert.equal(clear.hit, true);
});

test("lag-compensated shot still respects cover", () => {
  const hist: PositionSample[] = [
    { t: 0, pos: { x: 450, y: 320 } },
    { t: 500, pos: { x: 450, y: 360 } },
  ];
  // Rewound 100ms the target is near (450, 352); the wall at x 400..428 is in the way.
  const r = processShot(mk("a"), 100, { x: 450, y: 360 }, { shooterPos: { x: 360, y: 340 }, aim: { x: 90, y: 12 }, history: hist, now: 500 });
  assert.equal(r.hit, false);
});
