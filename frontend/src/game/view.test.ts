import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ARENA_HEIGHT, ARENA_WIDTH, P1_SPAWN, P2_SPAWN } from "./arena";
import { viewDirToWorld, viewToWorld, worldRectToView, worldToView } from "./view";

describe("view mapping", () => {
  it("leaves p1 untouched", () => {
    assert.deepEqual(worldToView({ x: 100, y: 50 }, "p1"), { x: 100, y: 50 });
    assert.deepEqual(viewDirToWorld({ x: 0, y: -1 }, "p1"), { x: 0, y: -1 });
  });

  it("rotates p2 by 180 degrees about the arena centre", () => {
    assert.deepEqual(worldToView({ x: 100, y: 50 }, "p2"), { x: ARENA_WIDTH - 100, y: ARENA_HEIGHT - 50 });
    assert.deepEqual(worldToView({ x: ARENA_WIDTH / 2, y: ARENA_HEIGHT / 2 }, "p2"), {
      x: ARENA_WIDTH / 2,
      y: ARENA_HEIGHT / 2,
    });
  });

  it("round-trips between view and world", () => {
    for (const side of ["p1", "p2"] as const) {
      const p = { x: 123.5, y: 321.25 };
      assert.deepEqual(viewToWorld(worldToView(p, side), side), p);
    }
  });

  it("puts each player's own spawn at the same screen corner (bottom-left)", () => {
    const own1 = worldToView(P1_SPAWN, "p1");
    const own2 = worldToView(P2_SPAWN, "p2");
    assert.deepEqual(own1, own2);
    assert.ok(own1.x < ARENA_WIDTH / 2 && own1.y > ARENA_HEIGHT / 2);
  });

  it("flips movement direction for p2 so W still moves up on screen", () => {
    assert.deepEqual(viewDirToWorld({ x: 0, y: -1 }, "p2"), { x: 0, y: 1 });
    assert.deepEqual(viewDirToWorld({ x: 1, y: 0 }, "p2"), { x: -1, y: 0 });
    assert.deepEqual(viewDirToWorld({ x: 0, y: 0 }, "p2"), { x: 0, y: 0 });
  });

  it("moving along the flipped direction moves the drawn point the way the key points", () => {
    const world = { x: 400, y: 300 };
    const dir = viewDirToWorld({ x: 0, y: -1 }, "p2"); // W
    const next = { x: world.x + dir.x * 10, y: world.y + dir.y * 10 };
    const before = worldToView(world, "p2");
    const after = worldToView(next, "p2");
    assert.equal(after.x, before.x);
    assert.equal(after.y, before.y - 10);
  });

  it("mirrors a rect without changing its size", () => {
    assert.deepEqual(worldRectToView({ x: 10, y: 20, w: 30, h: 40 }, "p1"), { x: 10, y: 20, w: 30, h: 40 });
    assert.deepEqual(worldRectToView({ x: 10, y: 20, w: 30, h: 40 }, "p2"), {
      x: ARENA_WIDTH - 40,
      y: ARENA_HEIGHT - 60,
      w: 30,
      h: 40,
    });
  });
});
