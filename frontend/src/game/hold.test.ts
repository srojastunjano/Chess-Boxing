import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { PIECE_SPECS } from "../art/pieces";
import { SPRITES } from "../art/weapons/specs";
import { WEAPONS } from "@chess-boxing/types/weapons";
import { gripOffset, isBehind, isFlipped, muzzleOffset } from "./hold";

const SIZE = 70;
const close = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-9, `${a} vs ${b}`);

describe("weapon hold", () => {
  it("puts the grip a hand's reach from the shoulder pivot along the aim", () => {
    const g = gripOffset("pawn", 0, SIZE);
    close(g.x, PIECE_SPECS.pawn.armLen * SIZE * Math.cos(0.4));
    close(g.y, PIECE_SPECS.pawn.shoulder[1] * SIZE);
    const down = gripOffset("pawn", Math.PI / 2, SIZE);
    close(down.x, 0);
    assert.ok(down.y > g.y);
  });

  it("flips only when aiming left, and goes behind the body only when aiming up", () => {
    assert.equal(isFlipped(0), false);
    assert.equal(isFlipped(Math.PI), true);
    assert.equal(isBehind(-Math.PI / 2), true);
    assert.equal(isBehind(Math.PI / 2), false);
    assert.equal(isBehind(0), false);
  });

  it("places the muzzle at the sprite's muzzle offset from the grip (drawn at natural size) when aimed right", () => {
    for (const tier of [0, 5, 14]) {
      const { grip, muzzle } = SPRITES[tier]!;
      const piece = WEAPONS[tier]!.piece;
      const g = gripOffset(piece, 0, SIZE);
      const m = muzzleOffset(piece, tier, 0, SIZE);
      close(m.x - g.x, muzzle[0] - grip[0]);
      close(m.y - g.y, muzzle[1] - grip[1]);
    }
  });

  it("mirrors the muzzle across the aim axis when the sprite is flipped, so the muzzle stays on the barrel side", () => {
    const tier = 8; // assault rifle: muzzle is above the grip in sprite space
    const piece = WEAPONS[tier]!.piece;
    const right = muzzleOffset(piece, tier, 0, SIZE);
    const left = muzzleOffset(piece, tier, Math.PI, SIZE);
    const gr = gripOffset(piece, 0, SIZE);
    const gl = gripOffset(piece, Math.PI, SIZE);
    close(left.x - gl.x, -(right.x - gr.x)); // along the aim axis it points the other way
    close(left.y - gl.y, right.y - gr.y); // the sprite is flipped vertically, so it stays above the grip
  });

  it("is a rigid rotation of the offset about the grip when not flipped", () => {
    const tier = 3;
    const piece = WEAPONS[tier]!.piece;
    const a = 0.7;
    const g = gripOffset(piece, a, SIZE);
    const m = muzzleOffset(piece, tier, a, SIZE);
    const base = muzzleOffset(piece, tier, 0, SIZE);
    const g0 = gripOffset(piece, 0, SIZE);
    const dx = base.x - g0.x;
    const dy = base.y - g0.y;
    close(m.x - g.x, dx * Math.cos(a) - dy * Math.sin(a));
    close(m.y - g.y, dx * Math.sin(a) + dy * Math.cos(a));
  });
});
