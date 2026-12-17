import { test } from "node:test";
import assert from "node:assert/strict";
import type { Player } from "../../types/index.js";
import {
  ARENA_CENTER,
  BLIGHT_CLOSED_MS,
  BLIGHT_DPS,
  BLIGHT_MAX_RADIUS,
  BLIGHT_MIN_RADIUS,
  BLIGHT_START_MS,
  P1_SPAWN,
  P2_SPAWN,
  blightRadius,
} from "@chess-boxing/types/arena";
import { GunManager, type GunSnapshot, type KillEvent, type RespawnEvent } from "../src/managers/GunManager.js";
import { MatchManager, PHASE_MS } from "../src/managers/MatchManager.js";
import { MAX_WEAPON_TIER } from "../src/services/GunGameService.js";

const mk = (id: string): Player => ({ id, weaponTier: 0, kills: 0, chessTimeMs: 0 });
const CORNER = { x: 0, y: 0 }; // as far from the center as the arena allows: outside every radius below the max

test("blightRadius: null before 45 s left, max at 45 s, linear to min at 15 s, min after", () => {
  assert.equal(blightRadius(BLIGHT_START_MS + 1), null);
  assert.equal(blightRadius(PHASE_MS), null);
  assert.equal(blightRadius(BLIGHT_START_MS), BLIGHT_MAX_RADIUS);
  assert.ok(Math.abs(blightRadius(30_000)! - (BLIGHT_MAX_RADIUS + BLIGHT_MIN_RADIUS) / 2) < 1e-9);
  assert.equal(blightRadius(BLIGHT_CLOSED_MS), BLIGHT_MIN_RADIUS);
  assert.equal(blightRadius(0), BLIGHT_MIN_RADIUS);
  assert.equal(blightRadius(-500), BLIGHT_MIN_RADIUS);
  assert.ok(Math.abs(BLIGHT_MAX_RADIUS - Math.hypot(640, 320)) < 1e-9);
});

/** Both players start protected in their bases at gun time 0; `a` is moved to the center, `b` to `bAt`. */
function duel(bAt = CORNER, aTier = 0) {
  const m = new GunManager();
  const a = mk("a");
  a.weaponTier = aTier;
  m.setPlayers(a, mk("b"), P1_SPAWN, P2_SPAWN, 0);
  m.getState("a")!.position = { ...ARENA_CENTER };
  m.getState("b")!.position = { ...bAt };
  return m;
}
const hp = (m: GunManager, id: string) => m.getState(id)!.hp;

test("no blight damage while no blight is set, or inside the circle", () => {
  const m = duel();
  m.step(60_000);
  assert.equal(hp(m, "b"), 100);
  m.getState("b")!.position = { x: ARENA_CENTER.x + 299, y: ARENA_CENTER.y };
  m.setBlightRadius(300);
  m.step(70_000);
  assert.equal(hp(m, "b"), 100);
  assert.equal(hp(m, "a"), 100);
});

test("outside the circle a player loses 10 HP per second, exactly, across small steps", () => {
  const whole = duel();
  whole.setBlightRadius(300);
  whole.step(1000);
  assert.equal(hp(whole, "b"), 90);

  const m = duel();
  m.setBlightRadius(300);
  for (let i = 1; i <= 63; i++) m.step(i * 16); // 1008 ms in 16 ms steps
  assert.equal(hp(m, "b"), 100 - Math.floor((1008 * BLIGHT_DPS) / 1000));
  assert.equal(hp(m, "a"), 100);
});

test("blight damage ignores an active base protection", () => {
  const m = duel({ ...P2_SPAWN }); // b stands in its own base, inside the 10 s window
  assert.equal(m.getState("b")!.protectionMs, 10_000);
  m.setBlightRadius(300);
  m.step(1000);
  assert.equal(hp(m, "b"), 90);
});

test("a blight death is a non-winning kill for the opponent, and the victim respawns protected", () => {
  const m = duel();
  const kills: KillEvent[] = [];
  const respawns: RespawnEvent[] = [];
  m.on("kill", (e: KillEvent) => kills.push(e));
  m.on("respawn", (e: RespawnEvent) => respawns.push(e));
  m.getState("b")!.hp = 5;
  m.setBlightRadius(300);
  m.step(20_000);
  assert.deepEqual(kills, [{ killerId: "a", victimId: "b", weaponTier: 0, killCount: 1, win: false, cause: "blight" }]);
  assert.equal(m.getState("a")!.weaponTier, 1);
  assert.equal(m.getState("a")!.killCount, 1);
  assert.equal(respawns.length, 1);
  assert.equal(respawns[0]!.playerId, "b");
  assert.deepEqual(m.getState("b")!.position, P2_SPAWN);
  assert.equal(hp(m, "b"), 100);
  assert.ok(m.getState("b")!.alive);
  m.tick(20_000);
  assert.equal(m.getState("b")!.protectionMs, 10_000); // the window restarts at the respawn
});

test("a blight kill never wins, even for the knife holder", () => {
  const m = duel(CORNER, MAX_WEAPON_TIER);
  const kills: KillEvent[] = [];
  m.on("kill", (e: KillEvent) => kills.push(e));
  m.getState("b")!.hp = 5;
  m.setBlightRadius(300);
  m.step(1000);
  assert.equal(kills.length, 1);
  assert.equal(kills[0]!.win, false);
  assert.equal(kills[0]!.weaponTier, MAX_WEAPON_TIER);
  assert.equal(hp(m, "b"), 100); // respawned: the match goes on
  m.step(1500);
  assert.equal(hp(m, "a"), 100);
});

test("the snapshot carries blightRadius, null when there is none", () => {
  const m = duel();
  const seen: (number | null)[] = [];
  m.on("state", (s: GunSnapshot) => seen.push(s.blightRadius));
  m.tick(100);
  m.setBlightRadius(412.5);
  m.tick(200);
  m.setBlightRadius(null);
  m.tick(300);
  assert.deepEqual(seen, [null, 412.5, null]);
});

function matchInGunPhase() {
  let t = 1_000_000;
  const m = new MatchManager({}, () => t);
  m.startMatch(mk("a"), mk("b"));
  const advance = (ms: number) => {
    t += ms;
    m.tick();
  };
  advance(PHASE_MS);
  assert.equal(m.phase, "gun");
  m.gun!.getState("a")!.position = { ...ARENA_CENTER };
  m.gun!.getState("b")!.position = { ...CORNER };
  return { m, advance };
}

test("MatchManager: the blight appears at 45 s left, closes by 15 s, and costs 10 HP/s outside", () => {
  const { m, advance } = matchInGunPhase();
  const b = m.gun!.getState("b")!;
  assert.equal(m.gun!.blightRadius, null);
  advance(PHASE_MS - BLIGHT_START_MS - 1000); // 46 s left
  assert.equal(m.gun!.blightRadius, null);
  assert.equal(b.hp, 100);
  advance(1000); // 45 s left
  assert.equal(m.gun!.blightRadius, BLIGHT_MAX_RADIUS);
  assert.equal(b.hp, 100);
  advance(30_000); // 15 s left
  assert.equal(m.gun!.blightRadius, BLIGHT_MIN_RADIUS);
  const before = b.hp;
  advance(1000);
  assert.equal(b.hp, before - 10);
  assert.equal(m.gun!.getState("a")!.hp, 100);
  m.stop();
});

test("MatchManager: no blight radius or damage during a chess phase", () => {
  const { m, advance } = matchInGunPhase();
  advance(PHASE_MS - 30_000); // 30 s left: the blight is active
  assert.notEqual(m.gun!.blightRadius, null);
  advance(30_000); // gun phase over
  assert.equal(m.phase, "chess");
  assert.equal(m.gun!.blightRadius, null);
  const b = m.gun!.getState("b")!;
  const before = b.hp;
  advance(60_000);
  assert.equal(b.hp, before);
  assert.equal(m.gun!.blightRadius, null);
  m.stop();
});
