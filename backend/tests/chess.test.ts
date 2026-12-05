import { test } from "node:test";
import assert from "node:assert/strict";
import { ChessManager } from "../src/managers/ChessManager.js";
import { checkGameStatus, initializeGame, validateMove } from "../src/services/ChessService.js";

function clocked() {
  let t = 0;
  const m = new ChessManager({}, () => t);
  return { m, advance: (ms: number) => { t += ms; } };
}

test("initializeGame gives 15 min each", () => {
  const g = initializeGame();
  assert.equal(g.whiteTime, 900000);
  assert.equal(g.blackTime, 900000);
});

test("valid move", () => {
  const r = validateMove(initializeGame().fen, "e2", "e4");
  assert.equal(r.legal, true);
  assert.match(r.newFen ?? "", /^rnbqkbnr\/pppppppp\/8\/8\/4P3/);
});

test("invalid move", () => {
  const r = validateMove(initializeGame().fen, "e2", "e5");
  assert.equal(r.legal, false);
  assert.ok(r.error);
});

test("checkmate (fool's mate) emits checkmate", () => {
  const { m } = clocked();
  const events: string[] = [];
  m.on("checkmate", () => events.push("checkmate"));
  m.makeMove("w", "f2", "f3");
  m.makeMove("b", "e7", "e5");
  m.makeMove("w", "g2", "g4");
  m.makeMove("b", "d8", "h4");
  assert.deepEqual(events, ["checkmate"]);
  assert.equal(checkGameStatus(m.fen), "checkmate");
  assert.equal(m.isOver, true);
});

test("stalemate detected and emitted", () => {
  const fen = "7k/5Q2/8/8/8/8/8/K7 w - - 0 1";
  assert.equal(checkGameStatus(fen), "active");
  const m = new ChessManager();
  m.fen = "7k/8/6Q1/8/8/8/8/K7 w - - 0 1";
  let fired = false;
  m.on("stalemate", () => { fired = true; });
  assert.equal(m.makeMove("w", "g6", "f7").legal, true);
  assert.equal(fired, true);
  assert.equal(checkGameStatus(m.fen), "stalemate");
});

test("timeout emitted when clock expires", () => {
  const { m, advance } = clocked();
  let who = "";
  m.on("timeout", (c) => { who = String(c); });
  m.start();
  advance(900001);
  assert.equal(m.checkTimeout(), true);
  assert.equal(who, "w");
  assert.equal(m.times.w, 0);
  assert.equal(m.makeMove("w", "e2", "e4").legal, false);
});

test("time increment of 10s applied per move", () => {
  const { m, advance } = clocked();
  m.start();
  advance(5000);
  assert.equal(m.makeMove("w", "e2", "e4").legal, true);
  assert.equal(m.times.w, 900000 - 5000 + 10000);
  assert.equal(m.times.b, 900000);
  assert.equal(m.history.length, 1);
});

test("rejects wrong turn", () => {
  const { m } = clocked();
  assert.equal(m.makeMove("b", "e7", "e5").legal, false);
});
