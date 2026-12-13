import { test } from "node:test";
import assert from "node:assert/strict";
import { WebSocket } from "ws";
import type { Message, Player } from "../../types/index.js";
import { MAX_WEAPON_TIER, WEAPONS } from "@chess-boxing/types/weapons";
import { GunManager, type ReloadEvent } from "../src/managers/GunManager.js";
import { MatchManager, PHASE_MS } from "../src/managers/MatchManager.js";
import { createServer } from "../src/server.js";

const mk = (id: string, weaponTier = 0): Player => ({ id, weaponTier, kills: 0, chessTimeMs: 0 });
const EAST = { x: 1, y: 0 };
const PISTOL = WEAPONS[0]!;

// Open ground, no cover on y=250 between x=200 and x=400 (same lane as damage.test.ts).
function setup(tier = 0) {
  const m = new GunManager();
  m.setPlayers(mk("a", tier), mk("b"), { x: 200, y: 250 }, { x: 400, y: 250 }, 0);
  const shots: unknown[] = [];
  const reloads: ReloadEvent[] = [];
  m.on("shot", (e) => shots.push(e));
  m.on("reload", (e: ReloadEvent) => reloads.push(e));
  return { m, shots, reloads };
}

test("a shot faster than fireIntervalMs is rejected with no shot event", () => {
  const { m, shots } = setup();
  assert.equal(m.handleShot("a", EAST, 0, 1000), true);
  assert.equal(m.handleShot("a", EAST, 0, 1000 + PISTOL.fireIntervalMs - 1), false);
  assert.equal(shots.length, 1);
  assert.equal(m.getState("a")!.ammo, PISTOL.magazine - 1);
  assert.equal(m.getState("b")!.hp, 90);
  assert.equal(m.handleShot("a", EAST, 0, 1000 + PISTOL.fireIntervalMs), true);
  assert.equal(shots.length, 2);
});

test("ammo decrements per accepted shot, including misses", () => {
  const { m } = setup();
  assert.equal(m.getState("a")!.ammo, PISTOL.magazine);
  m.handleShot("a", { x: -1, y: 0 }, 0, 1000); // miss
  m.handleShot("a", EAST, 0, 2000); // hit
  m.step(2500);
  assert.equal(m.getState("a")!.ammo, PISTOL.magazine - 2);
});

test("empty magazine auto-reloads; shots are rejected until reloadMs elapses, then ammo is full", () => {
  const { m, shots, reloads } = setup();
  m.getState("b")!.hp = 1000;
  let t = 1000;
  for (let i = 0; i < PISTOL.magazine; i++, t += PISTOL.fireIntervalMs) {
    assert.equal(m.handleShot("a", { x: -1, y: 0 }, 0, t), true);
  }
  const lastShot = t - PISTOL.fireIntervalMs;
  assert.equal(shots.length, PISTOL.magazine);
  assert.equal(m.getState("a")!.ammo, 0);
  assert.equal(m.getState("a")!.reloading, true);
  assert.deepEqual(reloads, [{ playerId: "a", endsAt: lastShot + PISTOL.reloadMs }]);

  m.handleShot("a", EAST, 0, lastShot + PISTOL.reloadMs - 1);
  assert.equal(shots.length, PISTOL.magazine); // rejected, no event

  assert.equal(m.handleShot("a", EAST, 0, lastShot + PISTOL.reloadMs), true);
  assert.equal(m.getState("a")!.reloading, false);
  assert.equal(m.getState("a")!.ammo, PISTOL.magazine - 1);
});

test("tick completes a reload", () => {
  const { m } = setup();
  m.handleShot("a", EAST, 0, 1000);
  m.handleReload("a", 1100);
  assert.equal(m.getState("a")!.reloading, true);
  m.tick(1100 + PISTOL.reloadMs - 1);
  assert.equal(m.getState("a")!.reloading, true);
  m.tick(1100 + PISTOL.reloadMs);
  assert.equal(m.getState("a")!.reloading, false);
  assert.equal(m.getState("a")!.ammo, PISTOL.magazine);
});

test("R mid-magazine starts a reload and emits reload; shots are rejected meanwhile", () => {
  const { m, shots, reloads } = setup();
  m.handleShot("a", EAST, 0, 1000);
  m.handleReload("a", 1500);
  assert.deepEqual(reloads, [{ playerId: "a", endsAt: 1500 + PISTOL.reloadMs }]);
  assert.equal(m.getState("a")!.reloading, true);
  assert.equal(m.handleShot("a", EAST, 0, 2000), false);
  assert.equal(shots.length, 1);
  m.handleReload("a", 1600); // already reloading
  assert.equal(reloads.length, 1);
});

test("R with a full magazine or with the knife does nothing", () => {
  const { m, reloads } = setup();
  m.handleReload("a", 1000);
  assert.equal(m.getState("a")!.reloading, false);
  assert.equal(reloads.length, 0);

  const k = setup(MAX_WEAPON_TIER);
  k.m.getState("b")!.position = { x: 230, y: 250 };
  k.m.handleReload("a", 1000);
  assert.equal(k.reloads.length, 0);
  assert.equal(k.m.getState("a")!.reloading, false);
});

test("the knife never runs out of ammo", () => {
  const { m, reloads } = setup(MAX_WEAPON_TIER);
  for (let i = 0; i < 50; i++) m.handleShot("a", { x: -1, y: 0 }, 0, 1000 + i * 1000);
  assert.equal(m.getState("a")!.reloading, false);
  assert.equal(reloads.length, 0);
  assert.equal(m.handleShot("a", { x: -1, y: 0 }, 0, 100_000), false);
  assert.equal(m.getState("a")!.ammo, Infinity);
});

test("kill gives the shooter a full magazine for the new weapon and cancels a reload", () => {
  const { m } = setup();
  m.getState("b")!.hp = 10;
  // Spend ammo and start a reload, then kill with the next accepted shot.
  m.handleShot("a", { x: -1, y: 0 }, 0, 1000);
  m.handleReload("a", 1100);
  assert.equal(m.getState("a")!.reloading, true);
  // Reload in progress blocks the kill shot; wait it out, then fire the killing shot as the last round.
  m.getState("a")!.ammo = 1;
  assert.equal(m.handleShot("a", EAST, 0, 1100 + PISTOL.reloadMs), true);
  m.step(1100 + PISTOL.reloadMs + 300); // the round arrives: kill, advance to the revolver
  const a = m.getState("a")!;
  assert.equal(a.weaponTier, 1);
  assert.equal(a.reloading, false); // last round would have auto-reloaded the old weapon; cancelled
  assert.equal(a.ammo, WEAPONS[1]!.magazine);
  assert.equal(m.handleShot("a", { x: -1, y: 0 }, 0, 1100 + PISTOL.reloadMs + WEAPONS[1]!.fireIntervalMs), true);
  assert.equal(m.getState("a")!.ammo, WEAPONS[1]!.magazine - 1);
});

test("respawn gives the victim a full magazine and cancels a reload", () => {
  const { m } = setup();
  m.getState("b")!.hp = 10;
  m.getState("a")!.ammo = 5;
  const b = m.getState("b")!;
  b.ammo = 1;
  b.reloading = true;
  assert.equal(m.handleShot("a", EAST, 0, 1000), true);
  m.step(1500);
  assert.equal(b.alive, true);
  assert.equal(b.ammo, WEAPONS[0]!.magazine);
  assert.equal(b.reloading, false);
});

test("MatchManager ignores reload outside the gun phase", () => {
  let t = 1_000_000;
  const m = new MatchManager({}, () => t);
  m.startMatch(mk("a"), mk("b"));
  const reloads: ReloadEvent[] = [];
  m.gun!.on("reload", (e: ReloadEvent) => reloads.push(e));
  m.gun!.getState("a")!.ammo = 3;
  m.handleGunReload("a"); // chess phase
  assert.equal(reloads.length, 0);
  assert.equal(m.gun!.getState("a")!.reloading, false);

  t += PHASE_MS;
  m.tick();
  assert.equal(m.phase, "gun");
  m.handleGunReload("a");
  assert.equal(reloads.length, 1);
  assert.equal(m.gun!.getState("a")!.reloading, true);
  m.stop();
});

test("server routes reload and includes ammo/reloading in state", async () => {
  const PORT = 18932;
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
    w.ws.send(JSON.stringify({ type: "join", payload: { roomCode: "AMMO01" } }));
    b.ws.send(JSON.stringify({ type: "join", payload: { roomCode: "AMMO01" } }));
    while (w.states.length === 0) await new Promise((r) => setTimeout(r, 10));
    const gun = (w.states.at(-1)!.payload as { gunState: { p1: { ammo: number; reloading: boolean } } }).gunState;
    assert.deepEqual({ ammo: gun.p1.ammo, reloading: gun.p1.reloading }, { ammo: PISTOL.magazine, reloading: false });

    const match = server.sessions.rooms.get("AMMO01")!.match!;
    const calls: string[] = [];
    match.handleGunReload = (id) => void calls.push(id);
    w.ws.send(JSON.stringify({ type: "reload" })); // absent payload
    w.ws.send(JSON.stringify({ type: "reload", payload: {} }));
    while (calls.length < 2) await new Promise((r) => setTimeout(r, 10));
    const me = server.sessions.rooms.get("AMMO01")!.players[0]!.id;
    assert.deepEqual(calls, [me, me]);
  } finally {
    w.ws.close();
    b.ws.close();
    server.close();
  }
});
