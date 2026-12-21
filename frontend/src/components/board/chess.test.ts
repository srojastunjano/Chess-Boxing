import assert from "node:assert/strict";
import { test } from "node:test";
import { checkedKing, clickSquare, diffBoards, displayPos, displaySquares, isLightSquare, legalTargets, parseFen, turnOf, type Board } from "./chess";

const START = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const diff = (a: string, b: string) => diffBoards(parseFen(a), parseFen(b));

test("parseFen reads the start position", () => {
  const b = parseFen(START);
  assert.equal(Object.keys(b).length, 32);
  assert.equal(b.e1, "wK");
  assert.equal(b.d8, "bQ");
  assert.equal(b.a2, "wP");
  assert.equal(b.h7, "bP");
  assert.equal(b.e4, undefined);
});

test("parseFen handles gaps and an empty board", () => {
  assert.deepEqual(parseFen("8/8/8/8/8/8/8/8 w - - 0 1"), {});
  assert.deepEqual(parseFen("4k3/8/8/8/8/8/8/R3K3 w - - 0 1"), { e8: "bK", a1: "wR", e1: "wK" });
});

test("turnOf", () => {
  assert.equal(turnOf(START), "w");
  assert.equal(turnOf("8/8/8/8/8/8/8/8 b - - 0 1"), "b");
});

test("displaySquares: white at the bottom starts at a8, black at the bottom starts at h1", () => {
  const w = displaySquares("w");
  const b = displaySquares("b");
  assert.equal(w.length, 64);
  assert.equal(new Set(w).size, 64);
  assert.deepEqual([w[0], w[7], w[56], w[63]], ["a8", "h8", "a1", "h1"]);
  assert.deepEqual([b[0], b[7], b[56], b[63]], ["h1", "a1", "h8", "a8"]);
});

test("displayPos agrees with displaySquares in both views", () => {
  for (const view of ["w", "b"] as const) {
    displaySquares(view).forEach((name, i) => assert.deepEqual(displayPos(name, view), { col: i % 8, row: Math.floor(i / 8) }));
  }
});

test("a1 is dark, h1 is light, and display (0, 0) is light in both views", () => {
  assert.equal(isLightSquare("a1"), false);
  assert.equal(isLightSquare("h1"), true);
  for (const view of ["w", "b"] as const) assert.equal(isLightSquare(displaySquares(view)[0]), true);
});

test("diffBoards: no change and non-moves give null", () => {
  assert.equal(diff(START, START), null);
  assert.equal(diff(START, "8/8/8/8/8/8/8/8 w - - 0 1"), null);
  // two white moves at once
  assert.equal(diff(START, "rnbqkbnr/pppppppp/8/8/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 0 1"), null);
});

test("diffBoards: a plain move", () => {
  const d = diff(START, "rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1");
  assert.deepEqual(d, { moves: [{ from: "e2", to: "e4", piece: "wP", landed: "wP" }], captured: [] });
});

test("diffBoards: a capture reports the victim on the destination square", () => {
  const d = diff("rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2", "rnbqkbnr/ppp1pppp/8/3P4/8/8/PPPP1PPP/RNBQKBNR b KQkq - 0 2");
  assert.deepEqual(d?.moves, [{ from: "e4", to: "d5", piece: "wP", landed: "wP" }]);
  assert.deepEqual(d?.captured, [{ square: "d5", piece: "bP" }]);
});

test("diffBoards: en passant removes the pawn behind the destination", () => {
  const d = diff("rnbqkbnr/1pppp1pp/p7/4Pp2/8/8/PPPP1PPP/RNBQKBNR w KQkq f6 0 3", "rnbqkbnr/1pppp1pp/p4P2/8/8/8/PPPP1PPP/RNBQKBNR b KQkq - 0 3");
  assert.deepEqual(d?.moves, [{ from: "e5", to: "f6", piece: "wP", landed: "wP" }]);
  assert.deepEqual(d?.captured, [{ square: "f5", piece: "bP" }]);
});

test("diffBoards: castling moves the king and the rook, with no capture", () => {
  const d = diff("r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1", "r3k2r/8/8/8/8/8/8/R4RK1 b kq - 1 1");
  assert.equal(d?.moves.length, 2);
  assert.deepEqual(d?.moves.map((m) => `${m.from}${m.to}`).sort(), ["e1g1", "h1f1"]);
  assert.deepEqual(d?.captured, []);
});

test("diffBoards: promotion changes the piece that lands", () => {
  const d = diff("1r5k/P7/8/8/8/8/8/K7 w - - 0 1", "Qr5k/8/8/8/8/8/8/K7 b - - 0 1");
  assert.deepEqual(d?.moves, [{ from: "a7", to: "a8", piece: "wP", landed: "wQ" }]);
  assert.deepEqual(d?.captured, []);
});

test("diffBoards: promotion with capture", () => {
  const d = diff("1r5k/P7/8/8/8/8/8/K7 w - - 0 1", "1Q5k/8/8/8/8/8/8/K7 b - - 0 1");
  assert.deepEqual(d?.moves, [{ from: "a7", to: "b8", piece: "wP", landed: "wQ" }]);
  assert.deepEqual(d?.captured, [{ square: "b8", piece: "bR" }]);
});

test("checkedKing: not in check at the start, found for a queen check and fool's mate", () => {
  assert.equal(checkedKing(parseFen(START), "w"), null);
  assert.equal(checkedKing(parseFen("r1b1kbnr/1pp2ppp/p1p5/8/4q3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 7"), "w"), "e1");
  assert.equal(checkedKing(parseFen("rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3"), "w"), "e1");
});

test("checkedKing: knights, pawns and blocked sliders", () => {
  assert.equal(checkedKing(parseFen("4k3/8/8/8/8/3n4/8/4K3 w - - 0 1"), "w"), "e1");
  assert.equal(checkedKing(parseFen("4k3/8/8/8/8/8/3p4/4K3 w - - 0 1"), "w"), "e1");
  assert.equal(checkedKing(parseFen("4k3/8/8/8/8/8/5P2/4K3 b - - 0 1"), "b"), null);
  // rook on e8 blocked by a pawn on e2
  assert.equal(checkedKing(parseFen("4r2k/8/8/8/8/8/4P3/4K3 w - - 0 1"), "w"), null);
  // pawns capture forward-diagonally only: a black pawn on e2 does not attack e1
  assert.equal(checkedKing(parseFen("7k/8/8/8/8/8/4p3/4K3 w - - 0 1"), "w"), null);
});

const board: Board = parseFen(START);
const click = (square: string, o: Partial<Parameters<typeof clickSquare>[0]> = {}) =>
  clickSquare({ board, turn: "w", playerColor: "w", selected: null, targets: [], square, gameOver: false, ...o });

test("clickSquare: select an own piece on your turn only", () => {
  assert.deepEqual(click("e2"), { selected: "e2" });
  assert.deepEqual(click("e7"), { selected: null });
  assert.deepEqual(click("e4"), { selected: null });
  assert.deepEqual(click("e2", { turn: "b" }), { selected: null });
});

test("clickSquare: a legal target places the piece, same square puts it back, another own piece switches", () => {
  const held = { selected: "e2", targets: ["e3", "e4"] };
  assert.deepEqual(click("e4", held), { selected: null, move: { from: "e2", to: "e4" } });
  assert.deepEqual(click("e2", held), { selected: null });
  assert.deepEqual(click("d2", held), { selected: "d2" });
});

test("clickSquare: an illegal square puts the piece back without sending a move", () => {
  const held = { selected: "e2", targets: ["e3", "e4"] };
  assert.deepEqual(click("e5", held), { selected: null });
  assert.deepEqual(click("e7", held), { selected: null });
});

test("legalTargets: pawn pushes, knight jumps, captures, castling, pins and promotion", () => {
  assert.deepEqual(legalTargets(START, "e2").sort(), ["e3", "e4"]);
  assert.deepEqual(legalTargets(START, "g1").sort(), ["f3", "h3"]);
  assert.deepEqual(legalTargets(START, "e1"), []);
  // not the side to move
  assert.deepEqual(legalTargets(START, "e7"), []);
  // pawn capture
  assert.ok(legalTargets("rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2", "e4").includes("d5"));
  // castling both ways
  assert.ok(["c1", "g1"].every((s) => legalTargets("r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1", "e1").includes(s)));
  // a pinned knight cannot move
  assert.deepEqual(legalTargets("4r2k/8/8/8/8/8/4N3/4K3 w - - 0 1", "e2"), []);
  // four promotions to one square count once
  assert.deepEqual(legalTargets("7k/P7/8/8/8/8/8/K7 w - - 0 1", "a7"), ["a8"]);
  assert.deepEqual(legalTargets("not a fen", "e2"), []);
});

test("clickSquare: nothing happens once the game is over", () => {
  assert.deepEqual(click("e2", { gameOver: true }), { selected: null });
  assert.deepEqual(click("e4", { selected: "e2", gameOver: true }), { selected: "e2" });
});
