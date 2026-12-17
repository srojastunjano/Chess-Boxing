import { test } from "node:test";
import assert from "node:assert/strict";
import type { Player } from "../../types/index.js";
import { COVERS, COVER_MAX_HP, type Vec2 } from "@chess-boxing/types/arena";
import { GunManager, type CoverHitEvent } from "../src/managers/GunManager.js";
import { knifeHits } from "../src/services/GunGameService.js";
import { MatchManager, PHASE_MS } from "../src/managers/MatchManager.js";

const mk = (id: string, weaponTier = 0): Player => ({ id, weaponTier, kills: 0, chessTimeMs: 0 });

const TREE = COVERS.find((c) => c.kind === "tree" && c.x === 420 && c.y === 520)!; // 420..480 x 520..580
const WALL = COVERS.find((c) => c.kind === "wall" && c.x === 330 && c.y === 90)!; // 330..480 x 90..118
const EAST = { x: 1, y: 0 };

// Pistol (10 dmg) from x=320 along y=550 crosses the tree and reaches b at x=580.
const A_TREE: Vec2 = { x: 320, y: 550 };
const B_BEHIND_TREE: Vec2 = { x: 580, y: 550 };

function setup(tier = 0, a: Vec2 = A_TREE, b: Vec2 = B_BEHIND_TREE) {
  const m = new GunManager();
  m.setPlayers(mk("a", tier), mk("b"), a, b, 0);
  const events: CoverHitEvent[] = [];
  m.on("coverHit", (e: CoverHitEvent) => events.push(e));
  return { m, events };
}

test("coverState lists only breakable cover, initialised to max HP", () => {
  const { m } = setup();
  const state = m.coverState();
  const breakable = COVERS.filter((c) => c.kind !== "wall");
  assert.equal(Object.keys(state).length, breakable.length);
  for (const c of breakable) {
    assert.equal(state[c.id], COVER_MAX_HP[c.kind as "tree" | "rock"]);
  }
  assert.equal(state[WALL.id], undefined);
  assert.equal(m.intactCovers().length, COVERS.length);
});

test("shot at a tree damages it, is blocked, and does not hurt the player", () => {
  const { m, events } = setup();
  assert.equal(m.handleShot("a", EAST, 0, 10), true);
  m.step(500); // the round reaches the tree 100 px away
  assert.equal(m.getState("b")!.hp, 100);
  assert.equal(m.coverState()[TREE.id], 30);
  assert.deepEqual(events, [{ coverId: TREE.id, hp: 30, broken: false }]);
});

test("tree breaks after enough shots; then shots reach the player and movement passes through", () => {
  const { m, events } = setup();
  for (let i = 0; i < 4; i++) {
    assert.equal(m.handleShot("a", EAST, 0, 10 + i * 2000), true);
    m.step(500 + i * 2000);
  }
  assert.equal(m.coverState()[TREE.id], 0);
  assert.deepEqual(events.at(-1), { coverId: TREE.id, hp: 0, broken: true });
  assert.equal(events.length, 4);
  assert.equal(m.intactCovers().some((c) => c.id === TREE.id), false);
  assert.equal(m.getState("b")!.hp, 100);

  assert.equal(m.handleShot("a", EAST, 0, 20_000), true);
  m.step(20_500);
  assert.equal(m.getState("b")!.hp, 90);
  assert.equal(events.length, 4); // no further cover events

  const p = m.handleMove("a", { x: 350, y: 550 }, 100);
  assert.deepEqual(p, { x: 350, y: 550 });
  // Walk through the former tree area (x 420..480); the 300 px/s cap allows 75 px per 250 ms.
  let t = 100;
  for (let i = 0; i < 4; i++) m.handleMove("a", { x: 520, y: 550 }, (t += 250));
  assert.deepEqual(m.getState("a")!.position, { x: 520, y: 550 });
});

test("intact tree blocks movement", () => {
  const { m } = setup(0, { x: 400, y: 550 });
  let t = 0;
  for (let i = 0; i < 4; i++) m.handleMove("a", { x: 520, y: 550 }, (t += 250));
  assert.ok(m.getState("a")!.position.x < TREE.x);
});

test("a miss that hits breakable cover along the ray damages it", () => {
  const { m, events } = setup(0, A_TREE, { x: 320, y: 610 });
  assert.equal(m.handleShot("a", EAST, 0, 10), true);
  m.step(500);
  assert.equal(m.coverState()[TREE.id], 30);
  assert.equal(events.length, 1);
});

test("cover beyond weapon range is not damaged", () => {
  // Pistol range is 900; the neutral-corner tree (x 90..154) is 906 px west of the shooter along y=140.
  const corner = COVERS.find((c) => c.kind === "tree" && c.x === 90 && c.y === 90)!;
  const { m, events } = setup(0, { x: 1060, y: 140 }, { x: 1100, y: 420 });
  assert.equal(m.handleShot("a", { x: -1, y: 0 }, 0, 10), true);
  m.step(3000); // far longer than the round's flight time
  assert.equal(m.coverState()[corner.id], 40);
  assert.equal(events.length, 0);
});

test("walls never take damage and always block", () => {
  const { m, events } = setup(0, { x: 250, y: 104 }, { x: 570, y: 104 });
  for (let i = 0; i < 20; i++) {
    assert.equal(m.handleShot("a", EAST, 0, 10 + i * 2000), true);
    m.step(500 + i * 2000);
  }
  assert.equal(m.getState("b")!.hp, 100);
  assert.equal(events.length, 0);
  assert.equal(m.coverState()[WALL.id], undefined);
  assert.ok(m.intactCovers().some((c) => c.id === WALL.id));
});

test("knife never damages cover and respects the covers list", () => {
  const { m, events } = setup(15, { x: 400, y: 550 }, { x: 450, y: 550 }); // target inside the tree's rect
  assert.equal(m.handleShot("a", EAST, 0, 10), false); // tree is between the knife and the target
  assert.equal(m.coverState()[TREE.id], 40);
  assert.equal(events.length, 0);
  assert.equal(knifeHits({ x: 400, y: 550 }, EAST, { x: 450, y: 550 }), false);
  assert.equal(knifeHits({ x: 400, y: 550 }, EAST, { x: 450, y: 550 }, []), true);
});

test("cover HP persists across a respawn", () => {
  const { m } = setup();
  m.handleShot("a", EAST, 0, 10); // tree -> 30
  m.step(500);
  m.getState("a")!.position = { x: 200, y: 180 };
  m.getState("b")!.position = { x: 400, y: 180 };
  m.getState("b")!.hp = 10;
  m.tick(15); // record the teleported positions for rewind
  assert.equal(m.handleShot("a", EAST, 0, 2000), true);
  m.step(2500); // kill + respawn
  assert.equal(m.getState("b")!.hp, 100);
  assert.equal(m.coverState()[TREE.id], 30);
});

test("cover HP persists across chess and gun phase switches", () => {
  let t = 1_000_000;
  const m = new MatchManager({}, () => t);
  m.startMatch(mk("a"), mk("b"));
  const gun = m.gun!;
  gun.getState("a")!.position = { ...A_TREE };
  gun.getState("b")!.position = { ...B_BEHIND_TREE };

  const toNextPhase = () => {
    t += PHASE_MS;
    m.tick();
  };
  toNextPhase();
  assert.equal(m.phase, "gun");
  m.handleGunShot("a", EAST, 0);
  t += 500;
  m.tick(); // the round reaches the tree
  assert.equal(gun.coverState()[TREE.id], 30);

  toNextPhase();
  assert.equal(m.phase, "chess");
  assert.equal(gun.coverState()[TREE.id], 30);

  toNextPhase();
  assert.equal(m.phase, "gun");
  assert.equal(gun.coverState()[TREE.id], 30);
  for (let i = 0; i < 3; i++) {
    t += 1000;
    m.handleGunShot("a", EAST, 0);
    t += 500;
    m.tick();
  }
  assert.equal(gun.coverState()[TREE.id], 0);

  toNextPhase();
  toNextPhase();
  assert.equal(m.phase, "gun");
  assert.equal(gun.coverState()[TREE.id], 0);
  assert.equal(gun.intactCovers().some((c) => c.id === TREE.id), false);
  m.stop();
});

test("state snapshot includes cover HP", () => {
  const { m } = setup();
  m.handleShot("a", EAST, 0, 10);
  m.step(500);
  let snap: { covers: Record<number, number> } | undefined;
  m.on("state", (s: { covers: Record<number, number> }) => (snap = s));
  m.tick(520);
  assert.equal(snap!.covers[TREE.id], 30);
});
