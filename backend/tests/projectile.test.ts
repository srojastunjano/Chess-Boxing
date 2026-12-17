import { test } from "node:test";
import assert from "node:assert/strict";
import { WebSocket } from "ws";
import type { Message, Player, ProjectileState } from "../../types/index.js";
import { ARENA_WIDTH, COVERS, PLAYER_RADIUS, type Vec2 } from "@chess-boxing/types/arena";
import { MAX_WEAPON_TIER, WEAPONS } from "@chess-boxing/types/weapons";
import { GunManager, type CoverHitEvent, type GunSnapshot, type KillEvent } from "../src/managers/GunManager.js";
import { MatchManager, PHASE_MS } from "../src/managers/MatchManager.js";
import { createServer } from "../src/server.js";
import { spawnProjectiles, stepProjectile, type Projectile } from "../src/services/ProjectileService.js";

const mk = (id: string, weaponTier = 0): Player => ({ id, weaponTier, kills: 0, chessTimeMs: 0 });
const EAST = { x: 1, y: 0 };
const WEST = { x: -1, y: 0 };
const PISTOL = WEAPONS[0]!;
const SMG_TIER = 4;
const DOUBLE_BARREL_TIER = 6;

const TREE = COVERS.find((c) => c.kind === "tree" && c.x === 420 && c.y === 520)!; // 420..480 x 520..580
const WALL = COVERS.find((c) => c.kind === "wall" && c.x === 400 && c.y === 220)!; // 400..428 x 220..380

// Open ground on y=180 between x=200 and x=400 (same lane as damage.test.ts).
function setup(tier = 0, a: Vec2 = { x: 200, y: 180 }, b: Vec2 = { x: 400, y: 180 }) {
  const m = new GunManager();
  const pa = mk("a", tier);
  m.setPlayers(pa, mk("b"), a, b, 0);
  return { m, a: pa };
}

const bullet = (pos: Vec2, vel: Vec2, weaponTier = 0, ownerId = "a"): Projectile => ({
  id: 1,
  ownerId,
  weaponTier,
  pos,
  vel,
  traveled: 0,
  bouncesLeft: WEAPONS[weaponTier]!.bounces ?? 0,
});

test("spawnProjectiles: one pellet flies straight along the aim at the weapon's speed", () => {
  const [p, ...rest] = spawnProjectiles(0, { x: 10, y: 20 }, { x: 0, y: 5 }, "a", 7);
  assert.equal(rest.length, 0);
  assert.equal(p!.id, 7);
  assert.equal(p!.ownerId, "a");
  assert.equal(p!.weaponTier, 0);
  assert.deepEqual(p!.pos, { x: 10, y: 20 });
  assert.ok(Math.abs(p!.vel.x) < 1e-9);
  assert.ok(Math.abs(p!.vel.y - PISTOL.projectileSpeed!) < 1e-9);
  assert.equal(p!.traveled, 0);
  assert.deepEqual(spawnProjectiles(0, { x: 10, y: 20 }, { x: 0, y: 0 }, "a", 1), []);
});

test("spawnProjectiles: the Double-Barrel fires 3 pellets spread evenly across spreadRad", () => {
  const w = WEAPONS[DOUBLE_BARREL_TIER]!;
  const ps = spawnProjectiles(DOUBLE_BARREL_TIER, { x: 100, y: 100 }, EAST, "a", 10);
  assert.deepEqual(ps.map((p) => p.id), [10, 11, 12]);
  const angles = ps.map((p) => Math.atan2(p.vel.y, p.vel.x));
  assert.ok(Math.abs(angles[1]!) < 1e-9);
  assert.ok(Math.abs(angles[0]! + w.spreadRad! / 2) < 1e-9);
  assert.ok(Math.abs(angles[2]! - w.spreadRad! / 2) < 1e-9);
  for (const p of ps) assert.ok(Math.abs(Math.hypot(p.vel.x, p.vel.y) - w.projectileSpeed!) < 1e-6);
});

test("stepProjectile: a free projectile advances by speed x dt and keeps flying", () => {
  const r = stepProjectile(bullet({ x: 100, y: 180 }, { x: 900, y: 0 }), 100, [], []);
  assert.equal(r.end, undefined);
  assert.ok(Math.abs(r.projectile.pos.x - 190) < 1e-9);
  assert.ok(Math.abs(r.projectile.traveled - 90) < 1e-9);
});

test("stepProjectile: ends at the arena edge", () => {
  const r = stepProjectile(bullet({ x: 100, y: 180 }, { x: -900, y: 0 }), 1000, [], []);
  assert.deepEqual(r.end, { kind: "edge" });
  assert.ok(Math.abs(r.projectile.pos.x) < 1e-9);
  const east = stepProjectile(bullet({ x: ARENA_WIDTH - 50, y: 180 }, { x: 900, y: 0 }), 1000, [], []);
  assert.deepEqual(east.end, { kind: "edge" });
});

test("stepProjectile: expires after its range", () => {
  const r = stepProjectile(bullet({ x: 100, y: 180 }, { x: 900, y: 0 }), 10_000, [], []);
  assert.deepEqual(r.end, { kind: "range" });
  assert.ok(Math.abs(r.projectile.traveled - PISTOL.range) < 1e-9);
  assert.ok(Math.abs(r.projectile.pos.x - (100 + PISTOL.range)) < 1e-9);
});

test("stepProjectile: ignores its owner and protected targets inside their base", () => {
  const owner = { id: "a", pos: { x: 150, y: 180 } };
  assert.equal(stepProjectile(bullet({ x: 100, y: 180 }, { x: 900, y: 0 }), 100, [], [owner]).end, undefined);
  // Protected inside its own P1 base (x <= 40, y >= 600); the same target unprotected, or outside the base, is hit.
  const safe = { id: "b", pos: { x: 30, y: 620 }, protectedBase: { x: 40, y: 600 } };
  const r = stepProjectile(bullet({ x: 100, y: 620 }, { x: -900, y: 0 }), 1000, [], [safe]);
  assert.deepEqual(r.end, { kind: "edge" });
  const exposed = { id: "b", pos: { x: 60, y: 620 }, protectedBase: { x: 40, y: 600 } };
  assert.deepEqual(stepProjectile(bullet({ x: 100, y: 620 }, { x: -900, y: 0 }), 1000, [], [{ id: "b", pos: safe.pos }]).end, {
    kind: "player",
    targetId: "b",
  });
  assert.deepEqual(stepProjectile(bullet({ x: 100, y: 620 }, { x: -900, y: 0 }), 1000, [], [exposed]).end, {
    kind: "player",
    targetId: "b",
  });
});

test("stepProjectile: a 2000 px/s SMG projectile cannot tunnel through a 28 px wall", () => {
  const speed = WEAPONS[SMG_TIER]!.projectileSpeed!;
  assert.equal(speed, 2000);
  // One huge step crossing the wall (x 400..428) many times over.
  const big = stepProjectile(bullet({ x: 370, y: 360 }, { x: speed, y: 0 }, SMG_TIER), 400, COVERS, []);
  assert.deepEqual(big.end, { kind: "cover", cover: WALL });
  assert.ok(Math.abs(big.projectile.pos.x - 400) < 1e-9);
  // Frame-sized steps, including one that lands inside the wall's x range.
  for (const dt of [16, 17, 33, 50]) {
    let p = bullet({ x: 370, y: 360 }, { x: speed, y: 0 }, SMG_TIER);
    let end;
    for (let i = 0; i < 10 && !end; i++) ({ projectile: p, end } = stepProjectile(p, dt, COVERS, []));
    assert.equal(end?.kind, "cover", `dt=${dt}`);
    assert.ok(p.pos.x <= 400 + 1e-9);
  }
});

test("stepProjectile: a fast projectile cannot tunnel through a player either", () => {
  const speed = WEAPONS[SMG_TIER]!.projectileSpeed!;
  const target = { id: "b", pos: { x: 200, y: 180 } };
  const r = stepProjectile(bullet({ x: 100, y: 180 }, { x: speed, y: 0 }, SMG_TIER), 100, [], [target]);
  assert.deepEqual(r.end, { kind: "player", targetId: "b" });
  assert.ok(Math.abs(r.projectile.pos.x - (200 - PLAYER_RADIUS)) < 1e-9);
  // Grazing past the edge of the circle misses.
  const miss = stepProjectile(bullet({ x: 100, y: 180 + PLAYER_RADIUS + 1 }, { x: speed, y: 0 }, SMG_TIER), 100, [], [target]);
  assert.equal(miss.end, undefined);
});

test("a pistol shot does not hit instantly; it hits a target in a clear lane for 10 damage once it arrives", () => {
  const { m } = setup();
  assert.equal(m.handleShot("a", EAST, 0, 1000), true);
  assert.equal(m.getState("b")!.hp, 100);
  assert.equal(m.projectileStates().length, 1);
  m.step(1050); // 45 px flown
  assert.equal(m.getState("b")!.hp, 100);
  assert.equal(m.projectileStates()[0]!.x, 245);
  m.step(1300); // gap is 200 - 16 px: arrives after ~204 ms
  assert.equal(m.getState("b")!.hp, 90);
  assert.equal(m.projectileStates().length, 0);
});

test("a projectile stops at a wall and never reaches the target behind it", () => {
  const { m } = setup(0, { x: 360, y: 360 }, { x: 450, y: 360 });
  assert.equal(m.handleShot("a", EAST, 0, 1000), true);
  m.step(1000 + 500);
  assert.equal(m.getState("b")!.hp, 100);
  assert.equal(m.projectileStates().length, 0);
  assert.equal(m.coverState()[WALL.id], undefined); // walls are indestructible
});

test("a projectile that leaves the arena is removed", () => {
  const { m } = setup();
  m.handleShot("a", WEST, 0, 1000);
  assert.equal(m.projectileStates().length, 1);
  m.step(1000 + 500); // 450 px of flight, only 200 px to the edge
  assert.equal(m.projectileStates().length, 0);
  assert.equal(m.getState("b")!.hp, 100);
});

test("a projectile damages a tree (40 to 30) and disappears", () => {
  const { m } = setup(0, { x: 320, y: 550 }, { x: 580, y: 550 });
  const events: CoverHitEvent[] = [];
  m.on("coverHit", (e: CoverHitEvent) => events.push(e));
  m.handleShot("a", EAST, 0, 1000);
  assert.deepEqual(events, []);
  m.step(1500);
  assert.equal(m.coverState()[TREE.id], 30);
  assert.deepEqual(events, [{ coverId: TREE.id, hp: 30, broken: false }]);
  assert.equal(m.projectileStates().length, 0);
  assert.equal(m.getState("b")!.hp, 100);
});

test("a projectile expires after its range without hitting anything", () => {
  const { m } = setup(0, { x: 1200, y: 620 }, { x: 100, y: 300 });
  m.handleShot("a", WEST, 0, 1000);
  m.step(1000 + 500);
  assert.equal(m.projectileStates().length, 1);
  assert.ok(Math.abs(m.projectileStates()[0]!.x - (1200 - 450)) < 1e-9);
  m.step(1000 + 1500); // pistol range 900 px at 900 px/s: gone after 1 s (the lane along y=620 to x=300 is clear)
  assert.equal(m.projectileStates().length, 0);
});

test("a projectile ignores its owner and a target protected in its own base", () => {
  const { m } = setup(0, { x: 100, y: 620 }, { x: 30, y: 620 }); // b's base is the P1 corner, within its first 10 s
  m.handleShot("a", WEST, 0, 1000);
  m.step(1000 + 500);
  assert.equal(m.getState("b")!.hp, 100);
  assert.equal(m.getState("a")!.hp, 100);
  assert.equal(m.projectileStates().length, 0);
});

test("handleShot returns true for an accepted projectile shot even when it will miss", () => {
  const { m } = setup();
  assert.equal(m.handleShot("a", { x: 0, y: 1 }, 0, 1000), true);
  assert.equal(m.getState("a")!.ammo, PISTOL.magazine - 1);
});

test("latency fast-forwards a new projectile: it spawns ahead of the shooter, capped at 200 ms", () => {
  const { m } = setup(0, { x: 200, y: 180 }, { x: 400, y: 400 });
  m.handleShot("a", EAST, 100, 1000);
  assert.ok(Math.abs(m.projectileStates()[0]!.x - (200 + 90)) < 1e-9);

  const capped = setup(0, { x: 200, y: 180 }, { x: 400, y: 400 }).m;
  capped.handleShot("a", EAST, 5000, 1000); // clamped to MAX_REWIND_MS = 200
  assert.ok(Math.abs(capped.projectileStates()[0]!.x - (200 + 180)) < 1e-9);
});

test("latency fast-forward can hit a close target immediately", () => {
  const { m } = setup(0, { x: 200, y: 180 }, { x: 300, y: 180 });
  m.handleShot("a", EAST, 150, 1000); // 135 px of catch-up flight reaches b at x=284
  assert.equal(m.getState("b")!.hp, 90);
  assert.equal(m.projectileStates().length, 0);
});

test("a projectile kill advances the owner and respawns the victim", () => {
  const { m, a } = setup();
  const kills: KillEvent[] = [];
  m.on("kill", (e: KillEvent) => kills.push(e));
  m.getState("b")!.hp = 10;
  m.handleShot("a", EAST, 0, 1000);
  m.step(1500);
  assert.equal(kills.length, 1);
  assert.equal(kills[0]!.win, false);
  assert.equal(a.weaponTier, 1);
  assert.equal(a.kills, 1);
  assert.equal(m.getState("b")!.hp, 100);
  assert.deepEqual(m.getState("b")!.position, { x: 400, y: 180 });
});

test("a projectile kill never wins, even if the owner reached the knife tier while it flew", () => {
  const { m, a } = setup();
  const kills: KillEvent[] = [];
  m.on("kill", (e: KillEvent) => kills.push(e));
  m.handleShot("a", EAST, 0, 1000);
  a.weaponTier = MAX_WEAPON_TIER;
  m.getState("b")!.hp = 10;
  m.step(1500);
  assert.equal(kills.length, 1);
  assert.equal(kills[0]!.win, false);
  assert.notEqual(m.handleMove("a", { x: 210, y: 180 }, 1600), undefined);
});

test("the Double-Barrel fires 3 projectiles that each deal damage", () => {
  const { m } = setup(DOUBLE_BARREL_TIER, { x: 200, y: 180 }, { x: 300, y: 180 });
  m.handleShot("a", EAST, 0, 1000);
  assert.equal(m.projectileStates().length, 3);
  m.step(1500);
  // Pellets at +-0.125 rad are 12.5 px off-axis at 100 px: the centre and both outer pellets are within 16 px.
  assert.ok(m.getState("b")!.hp < 100);
  assert.equal(m.projectileStates().length, 0);
});

test("the Laser Gun stays hitscan and the knife stays melee", () => {
  const { m: laser } = setup(12);
  assert.equal(laser.handleShot("a", EAST, 0, 1000), true);
  assert.equal(laser.getState("b")!.hp, 88);
  assert.equal(laser.projectileStates().length, 0);

  const { m: knife } = setup(MAX_WEAPON_TIER, { x: 200, y: 180 }, { x: 230, y: 180 });
  assert.equal(knife.handleShot("a", EAST, 0, 1000), true);
  assert.equal(knife.projectileStates().length, 0);
  assert.equal(knife.getState("b")!.hp, 0);
});

test("state snapshot includes projectiles", () => {
  const { m } = setup();
  m.handleShot("a", EAST, 0, 1000);
  let snap: GunSnapshot | undefined;
  m.on("state", (s: GunSnapshot) => (snap = s));
  m.tick(1050);
  assert.equal(snap!.projectiles.length, 1);
  assert.deepEqual(snap!.projectiles[0], { id: 1, x: 245, y: 180, weaponTier: 0 } satisfies ProjectileState);
});

test("projectiles do not move during a chess phase and resume in the next gun phase", () => {
  let t = 1_000_000;
  const m = new MatchManager({}, () => t);
  m.startMatch(mk("a"), mk("b"));
  const gun = m.gun!;
  gun.getState("a")!.position = { x: 200, y: 180 };
  gun.getState("b")!.position = { x: 400, y: 400 };

  t += PHASE_MS;
  m.tick();
  assert.equal(m.phase, "gun");
  t += PHASE_MS - 100;
  m.tick();
  assert.equal(m.handleGunShot("a", EAST, 0), true); // last 100 ms of the gun phase
  assert.equal(gun.projectileStates()[0]!.x, 200);

  t += 100;
  m.tick();
  assert.equal(m.phase, "chess");
  const frozenAt = gun.projectileStates()[0]!.x;
  assert.ok(Math.abs(frozenAt - 290) < 1e-6);

  t += 10_000;
  m.tick();
  assert.equal(gun.projectileStates()[0]!.x, frozenAt);
  t += PHASE_MS - 10_000;
  m.tick();
  assert.equal(m.phase, "gun");
  assert.equal(gun.projectileStates()[0]!.x, frozenAt); // not charged for the time spent frozen

  t += 100;
  m.tick();
  assert.ok(Math.abs(gun.projectileStates()[0]!.x - (frozenAt + 90)) < 1e-6);
  m.stop();
});

test("server state payload includes projectiles", async () => {
  const PORT = 18933;
  const server = createServer(PORT);
  const open = (): Promise<{ ws: WebSocket; states: Message[] }> =>
    new Promise((resolve) => {
      const ws = new WebSocket(`ws://localhost:${PORT}`);
      const states: Message[] = [];
      ws.on("message", (d) => {
        const msg = JSON.parse(d.toString()) as Message;
        if (msg.type === "state") states.push(msg);
      });
      ws.on("open", () => resolve({ ws, states }));
    });
  const w = await open();
  const b = await open();
  try {
    w.ws.send(JSON.stringify({ type: "join", payload: { roomCode: "PROJ01" } }));
    b.ws.send(JSON.stringify({ type: "join", payload: { roomCode: "PROJ01" } }));
    while (w.states.length === 0) await new Promise((r) => setTimeout(r, 10));
    assert.deepEqual((w.states.at(-1)!.payload as { projectiles: unknown }).projectiles, []);
    assert.equal((w.states.at(-1)!.payload as { blightRadius: unknown }).blightRadius, null);
  } finally {
    w.ws.close();
    b.ws.close();
    server.close();
  }
});
