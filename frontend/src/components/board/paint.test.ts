import assert from "node:assert/strict";
import { test } from "node:test";
import { boardArt, cornerArt, frameWidth, squareSize } from "./paint";

test("squareSize fits the 1366x768 and 1920x1080 stages within the 40 to 85 px range", () => {
  const small = squareSize(1366, 768, 112);
  assert.ok(small >= 56 && small <= 68, `got ${small}`);
  assert.equal(squareSize(1920, 1080, 112), 85);
  assert.equal(squareSize(300, 200, 112), 40);
});

test("squareSize shrinks as the viewport narrows and never grows past the height budget", () => {
  assert.ok(squareSize(700, 1080, 0) < squareSize(1366, 1080, 0));
  const sq = squareSize(1366, 768, 112);
  assert.ok(8 * sq + 2 * frameWidth(sq) + 96 <= 768 - 112);
});

test("frameWidth is 26 px on a 68 px square", () => {
  assert.equal(frameWidth(68), 26);
});

test("boardArt is deterministic and has 64 squares with three strokes each", () => {
  const a = boardArt(68);
  assert.equal(a.length, 64);
  assert.deepEqual(boardArt(68), a);
  assert.ok(a.every((s) => s.strokes.length === 3 && s.d.startsWith("M") && s.d.endsWith("Z")));
});

test("square outlines wobble by at most 1.5 px from the straight grid", () => {
  const sq = 68;
  const art = boardArt(sq);
  for (const [i, s] of art.entries()) {
    const col = i % 8;
    const row = Math.floor(i / 8);
    const nums = [...s.d.matchAll(/(-?\d+\.?\d*) (-?\d+\.?\d*)/g)].map((m) => [Number(m[1]), Number(m[2])]);
    assert.equal(nums.length, 9);
    // Points are: v, control, v, control, v, control, v, control, v (closing); vertices lie on the grid, controls on edge midlines.
    const expected = [
      [col, row], [col + 0.5, row], [col + 1, row], [col + 1, row + 0.5],
      [col + 1, row + 1], [col + 0.5, row + 1], [col, row + 1], [col, row + 0.5], [col, row],
    ];
    nums.forEach(([x, y], k) => {
      assert.ok(Math.abs(x - expected[k][0] * sq) <= 1.5 + 0.05, `square ${i} point ${k} x`);
      assert.ok(Math.abs(y - expected[k][1] * sq) <= 1.5 + 0.05, `square ${i} point ${k} y`);
    });
  }
});

test("neighbouring squares share edge geometry, so there are no gaps", () => {
  const art = boardArt(68);
  // right edge of square 0 is traversed down by it and up by square 1's left edge
  const pts = (d: string) => [...d.matchAll(/(-?\d+\.?\d*) (-?\d+\.?\d*)/g)].map((m) => `${m[1]} ${m[2]}`);
  const a = pts(art[0].d);
  const b = pts(art[1].d);
  assert.equal(a[2], b[0]);
  assert.equal(a[3], b[7]);
  assert.equal(a[4], b[6]);
});

test("corner art stays within 1.1 squares along an edge", () => {
  const sq = 68;
  for (const kind of ["moss", "ash"] as const) {
    const c = cornerArt(sq, kind);
    const xs = [...c.blob.matchAll(/(-?\d+\.?\d*)/g)].map((m) => Number(m[1]));
    assert.ok(Math.max(...xs) <= 1.1 * sq + 0.1);
    assert.equal(c.bits.length, 5);
  }
});
