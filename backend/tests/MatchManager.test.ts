import { test } from "node:test";
import assert from "node:assert/strict";
import type { Player } from "../../types/index.js";
import {
  GRACE_MS,
  MatchManager,
  PHASE_MS,
  type MatchEndEvent,
  type PhaseChangeEvent,
} from "../src/managers/MatchManager.js";
import { MAX_WEAPON_TIER } from "../src/services/GunGameService.js";

const mk = (id: string): Player => ({ id, weaponTier: 0, kills: 0, chessTimeMs: 0 });

function setup() {
  let t = 1_000_000;
  const clock = { advance: (ms: number) => (t += ms) };
  const phases: PhaseChangeEvent[] = [];
  const ends: MatchEndEvent[] = [];
  const m = new MatchManager(
    {
      phaseChange: (e) => phases.push(e as PhaseChangeEvent),
      matchEnd: (e) => ends.push(e as MatchEndEvent),
    },
    () => t,
  );
  const a = mk("a");
  const b = mk("b");
  m.startMatch(a, b);
  return { m, a, b, clock, phases, ends };
}

function play(m: MatchManager, moves: [string, string, string][]): void {
  for (const [id, from, to] of moves) assert.equal(m.handleChessMove(id, from, to).legal, true, `${from}${to}`);
}

test("phases alternate every 3 minutes and emit phaseChange", () => {
  const { m, clock, phases } = setup();
  assert.equal(m.phase, "chess");
  clock.advance(PHASE_MS - 1);
  m.tick();
  assert.equal(m.phase, "chess");
  clock.advance(1);
  m.tick();
  assert.equal(m.phase, "gun");
  clock.advance(PHASE_MS);
  m.tick();
  assert.equal(m.phase, "chess");
  assert.deepEqual(
    phases.map((p) => p.phase),
    ["chess", "gun", "chess"],
  );
  assert.equal(phases[1]!.timeRemaining, PHASE_MS);
  m.stop();
});

test("chess clock freezes during gun phase and resumes after", () => {
  const { m, clock } = setup();
  clock.advance(PHASE_MS);
  m.tick();
  const frozen = m.chess!.times.w;
  assert.equal(frozen, 900_000 - PHASE_MS);
  clock.advance(PHASE_MS - 1000);
  m.tick();
  assert.equal(m.chess!.times.w, frozen);
  clock.advance(1000);
  m.tick(); // back to chess
  clock.advance(5000);
  m.tick();
  assert.equal(m.chess!.times.w, frozen - 5000);
  m.stop();
});

test("gun actions are rejected in chess phase; chess moves rejected in gun phase", () => {
  const { m, clock } = setup();
  assert.equal(m.handleGunMove("a", { x: 100, y: 100 }), undefined);
  assert.equal(m.handleGunShot("a", { x: 1, y: 0 }, 0), false);
  clock.advance(PHASE_MS);
  m.tick();
  assert.equal(m.handleChessMove("a", "e2", "e4").legal, false);
  assert.notEqual(m.handleGunMove("a", { x: 25, y: 25 }), undefined);
  m.stop();
});

test("gun state is not broadcast while frozen but position is kept", async () => {
  const { m, clock } = setup();
  let broadcasts = 0;
  m.on("gunState", () => broadcasts++);
  clock.advance(PHASE_MS);
  m.tick();
  m.gun!.getState("a")!.position = { x: 200, y: 200 };
  clock.advance(PHASE_MS);
  m.tick(); // frozen
  const n = broadcasts;
  await new Promise((r) => setTimeout(r, 50));
  assert.equal(broadcasts, n);
  assert.deepEqual(m.gun!.getState("a")!.position, { x: 200, y: 200 });
  m.stop();
});

test("win: checkmate (fool's mate)", () => {
  const { m, ends } = setup();
  play(m, [["a", "f2", "f3"], ["b", "e7", "e5"], ["a", "g2", "g4"], ["b", "d8", "h4"]]);
  assert.equal(ends.length, 1);
  assert.equal(ends[0]!.reason, "checkmate");
  assert.equal(ends[0]!.winner, "b");
  assert.equal(m.isEnded, true);
});

test("win: chess timeout", () => {
  const { m, clock, ends } = setup();
  // Alternate phases so the clock cannot be exhausted in one go: burn white's 15 min.
  for (let i = 0; i < 5 && !m.isEnded; i++) {
    clock.advance(PHASE_MS);
    m.tick();
    clock.advance(PHASE_MS);
    m.tick();
  }
  assert.equal(ends.length, 1);
  assert.equal(ends[0]!.reason, "timeout");
  assert.equal(ends[0]!.winner, "b"); // white (a) is to move and ran out
});

function setupShot(m: MatchManager, clock: { advance: (n: number) => number }) {
  clock.advance(PHASE_MS);
  m.tick(); // gun phase
  clock.advance(5000);
  m.gun!.getState("b")!.position = { x: 400, y: 180 };
  m.gun!.getState("a")!.position = { x: 200, y: 180 };
  m.handleGunMove("b", { x: 400, y: 180 });
  m.handleGunMove("a", { x: 200, y: 180 });
  m.gun!.getState("b")!.hp = 10; // one pistol hit kills
}

test("win: knife kill", () => {
  const { m, a, clock, ends } = setup();
  setupShot(m, clock);
  a.weaponTier = MAX_WEAPON_TIER;
  m.gun!.getState("b")!.position = { x: 230, y: 180 }; // within knife reach
  assert.equal(m.handleGunShot("a", { x: 1, y: 0 }, 0), true);
  assert.equal(ends.length, 1);
  assert.equal(ends[0]!.reason, "knife");
  assert.equal(ends[0]!.winner, "a");
});

test("normal kill does not end match", () => {
  const { m, a, clock, ends } = setup();
  setupShot(m, clock);
  assert.equal(m.handleGunShot("a", { x: 1, y: 0 }, 0), true);
  clock.advance(500);
  m.tick(); // the round arrives
  assert.equal(a.kills, 1);
  assert.equal(ends.length, 0);
  m.stop();
});

test("win: stalemate decided by kill count", () => {
  const { m, a, clock, ends } = setup();
  setupShot(m, clock);
  m.handleGunShot("a", { x: 1, y: 0 }, 0);
  clock.advance(500);
  m.tick(); // the round arrives: a has 1 kill
  clock.advance(PHASE_MS - 500);
  m.tick(); // back to chess
  play(m, [
    ["a", "e2", "e3"], ["b", "a7", "a5"], ["a", "d1", "h5"], ["b", "a8", "a6"],
    ["a", "h5", "a5"], ["b", "h7", "h5"], ["a", "h2", "h4"], ["b", "a6", "h6"],
    ["a", "a5", "c7"], ["b", "f7", "f6"], ["a", "c7", "d7"], ["b", "e8", "f7"],
    ["a", "d7", "b7"], ["b", "d8", "d3"], ["a", "b7", "b8"], ["b", "d3", "h7"],
    ["a", "b8", "c8"], ["b", "f7", "g6"], ["a", "c8", "e6"],
  ]);
  assert.equal(ends.length, 1);
  assert.equal(ends[0]!.reason, "stalemate");
  assert.equal(ends[0]!.winner, a.id);
});

test("stalemate with equal kills is a draw (winner null)", () => {
  const { m, ends } = setup();
  play(m, [
    ["a", "e2", "e3"], ["b", "a7", "a5"], ["a", "d1", "h5"], ["b", "a8", "a6"],
    ["a", "h5", "a5"], ["b", "h7", "h5"], ["a", "h2", "h4"], ["b", "a6", "h6"],
    ["a", "a5", "c7"], ["b", "f7", "f6"], ["a", "c7", "d7"], ["b", "e8", "f7"],
    ["a", "d7", "b7"], ["b", "d8", "d3"], ["a", "b7", "b8"], ["b", "d3", "h7"],
    ["a", "b8", "c8"], ["b", "f7", "g6"], ["a", "c8", "e6"],
  ]);
  assert.equal(ends[0]!.winner, null);
});

test("disconnect: reconnect within grace keeps match alive", () => {
  const { m, clock, ends } = setup();
  m.handleDisconnect("a");
  clock.advance(GRACE_MS - 1);
  m.tick();
  assert.equal(m.getState().disconnected["a"], 1);
  m.handleReconnect("a");
  clock.advance(10_000);
  m.tick();
  assert.equal(ends.length, 0);
  assert.deepEqual(m.getState().disconnected, {});
  m.stop();
});

test("disconnect: forfeit after 30s grace", () => {
  const { m, clock, ends } = setup();
  m.handleDisconnect("a");
  clock.advance(GRACE_MS);
  m.tick();
  assert.equal(ends.length, 1);
  assert.equal(ends[0]!.reason, "forfeit");
  assert.equal(ends[0]!.winner, "b");
});

test("getState returns phase, fen and time remaining", () => {
  const { m, clock } = setup();
  clock.advance(1000);
  m.tick();
  const s = m.getState();
  assert.equal(s.phase, "chess");
  assert.equal(s.timeRemaining, PHASE_MS - 1000);
  assert.equal(s.players[0].chessTimeMs, 899_000);
  m.stop();
});
