import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { PLAYER_RADIUS, type PlayerGunState } from "./arena";
import {
  addEffect,
  capProjectiles,
  diffState,
  EFFECT_CAPS,
  flashMs,
  headingOf,
  hitSquash,
  muzzleBlend,
  MUZZLE_BLEND_MS,
  NUMBER_MERGE_MS,
  pruneEffects,
  pushHistory,
  rayLength,
  SHAKE_CAP_MS,
  SHAKE_CAP_PX,
  shakeAmplitude,
  shakeOffset,
  shakesFromExplosion,
  startShake,
  trailPoints,
  type Effect,
  type FxEvent,
  type History,
  type Snapshot,
} from "./effects";

const player = (over: Partial<PlayerGunState> = {}): PlayerGunState => ({
  position: { x: 100, y: 300 },
  weaponTier: 0,
  killCount: 0,
  alive: true,
  hp: 100,
  ammo: 12,
  reloading: false,
  ...over,
});
const snap = (p1: Partial<PlayerGunState> = {}, p2: Partial<PlayerGunState> = {}, projectiles: Snapshot["projectiles"] = []): Snapshot => ({
  p1: player(p1),
  p2: player({ position: { x: 900, y: 300 }, ...p2 }),
  projectiles,
});
const types = (events: FxEvent[]) => events.map((e) => e.type);

describe("diffState", () => {
  it("emits nothing when nothing changed", () => {
    assert.deepEqual(diffState(snap(), snap()), []);
  });

  it("a new projectile id is a shot by the player whose ammo dropped, aimed along the first-seen position", () => {
    const events = diffState(snap(), snap({}, { ammo: 11 }, [{ id: 1, x: 860, y: 300, weaponTier: 0 }]));
    assert.deepEqual(types(events), ["shot", "spawn"]);
    assert.deepEqual(events[0], { type: "shot", side: "p2", tier: 0, dir: { x: -1, y: 0 }, target: null });
    assert.deepEqual(events[1], { type: "spawn", id: 1, side: "p2", tier: 0, dir: { x: -1, y: 0 } });
  });

  it("tells shooters with the same tier apart by ammo, then by distance", () => {
    const round = [{ id: 7, x: 130, y: 300, weaponTier: 0 }];
    assert.equal((diffState(snap(), snap({ ammo: 11 }, {}, round))[1] as { side: string }).side, "p1");
    assert.equal((diffState(snap(), snap({}, {}, round))[0] as { side: string }).side, "p1"); // no ammo hint: nearest
  });

  it("averages the aim of a pellet fan into one shot", () => {
    const pellets = [
      { id: 1, x: 900 - 100 * Math.cos(0.2), y: 300 - 100 * Math.sin(0.2), weaponTier: 5 },
      { id: 2, x: 800, y: 300, weaponTier: 5 },
      { id: 3, x: 900 - 100 * Math.cos(0.2), y: 300 + 100 * Math.sin(0.2), weaponTier: 5 },
    ];
    const events = diffState(snap({}, { weaponTier: 5, ammo: 6 }), snap({}, { weaponTier: 5, ammo: 5 }, pellets));
    assert.equal(events.filter((e) => e.type === "shot").length, 1);
    assert.equal(events.filter((e) => e.type === "spawn").length, 3);
    const shot = events[0] as Extract<FxEvent, { type: "shot" }>;
    assert.ok(Math.abs(shot.dir!.x + 1) < 1e-9 && Math.abs(shot.dir!.y) < 1e-9);
  });

  it("an HP drop is a hit of that size, and the projectile that vanished on the body is its contact", () => {
    const prev = snap({ ammo: 12 }, {}, [{ id: 1, x: 880, y: 300, weaponTier: 0 }]);
    const next = snap({}, { hp: 90 });
    const events = diffState(prev, next);
    assert.deepEqual(types(events), ["hit", "impact"]);
    assert.deepEqual(events[0], { type: "hit", victim: "p2", attacker: "p1", tier: 0, damage: 10, killed: false, at: { x: 900, y: 300 }, splat: false });
    assert.deepEqual(events[1], { type: "impact", tier: 0, at: { x: 880, y: 300 }, contact: "p2" });
  });

  it("a hit with no projectile near the victim draws its own splat", () => {
    const events = diffState(snap({ weaponTier: 12, ammo: 10 }), snap({ weaponTier: 12, ammo: 9 }, { hp: 88 }));
    assert.deepEqual(types(events), ["shot", "hit"]); // hitscan: no projectile at all
    assert.equal((events[1] as { splat: boolean }).splat, true);
  });

  it("a vanished projectile away from any player is a plain impact", () => {
    const events = diffState(snap({}, {}, [{ id: 1, x: 500, y: 100, weaponTier: 4 }]), snap());
    assert.deepEqual(events, [{ type: "impact", tier: 4, at: { x: 500, y: 100 }, contact: null }]);
  });

  it("a kill loses the victim's remaining HP at the spot they fell, even though they respawn at full HP", () => {
    const prev = snap({ weaponTier: 0 }, { hp: 10, position: { x: 700, y: 200 } });
    const next = snap({ weaponTier: 1, killCount: 1 }, { hp: 100, position: { x: 900, y: 300 } });
    const hit = diffState(prev, next).find((e) => e.type === "hit") as Extract<FxEvent, { type: "hit" }>;
    assert.equal(hit.damage, 10);
    assert.equal(hit.killed, true);
    assert.equal(hit.tier, 0);
    assert.deepEqual(hit.at, { x: 700, y: 200 });
  });

  it("a knife kill shows the swing even though no ammo is spent and the match ends", () => {
    const prev = snap({ weaponTier: 15, ammo: null }, { hp: 100 });
    const next = snap({ weaponTier: 15, ammo: null, killCount: 8 }, { hp: 0, alive: false });
    const events = diffState(prev, next);
    assert.deepEqual(types(events), ["shot", "hit"]);
    const shot = events[0] as Extract<FxEvent, { type: "shot" }>;
    assert.equal(shot.side, "p1");
    assert.deepEqual(shot.dir, { x: 1, y: 0 });
    assert.deepEqual(shot.target, { x: 900, y: 300 });
    assert.equal((events[1] as { damage: number }).damage, 100);
  });

  it("ignores ammo refills and reloads", () => {
    assert.deepEqual(diffState(snap({ ammo: 0 }), snap({ ammo: 12 })), []);
  });

  it("only treats a contact near the victim as part of the hit", () => {
    const farOff = 900 - (PLAYER_RADIUS + 40) - 5;
    const prev = snap({}, {}, [{ id: 1, x: farOff, y: 300, weaponTier: 0 }]);
    const events = diffState(prev, snap({}, { hp: 90 }));
    assert.equal((events.find((e) => e.type === "hit") as { splat: boolean }).splat, true);
    assert.equal((events.find((e) => e.type === "impact") as { contact: unknown }).contact, null);
  });
});

describe("effect store", () => {
  const fx = (kind: Effect["kind"], startMs: number, over: Partial<Effect> = {}): Effect => ({
    kind, startMs, durMs: 100, x: 0, y: 0, rot: 0, tier: 0, size: 0, key: "", ...over,
  });

  it("drops the oldest effect of a kind beyond its cap and leaves other kinds alone", () => {
    const list: Effect[] = [fx("ring", 0)];
    for (let i = 0; i < EFFECT_CAPS.flash + 3; i++) addEffect(list, fx("flash", i + 1, { x: i }));
    const flashes = list.filter((e) => e.kind === "flash");
    assert.equal(flashes.length, EFFECT_CAPS.flash);
    assert.equal(flashes[0]!.x, 3);
    assert.equal(list.filter((e) => e.kind === "ring").length, 1);
  });

  it("caps match the budget", () => {
    assert.deepEqual(EFFECT_CAPS, { flash: 8, splat: 16, number: 6, ring: 4, beam: 2, swipe: 2 });
  });

  it("merges damage numbers on one victim within 250 ms", () => {
    const list: Effect[] = [];
    addEffect(list, fx("number", 1000, { key: "p2" }));
    addEffect(list, fx("number", 1000 + NUMBER_MERGE_MS - 1, { key: "p2" }));
    addEffect(list, fx("number", 1000 + NUMBER_MERGE_MS - 1, { key: "p1" }));
    addEffect(list, fx("number", 1000 + NUMBER_MERGE_MS, { key: "p2" }));
    assert.equal(list.length, 3);
  });

  it("prunes expired effects", () => {
    const list = [fx("splat", 0), fx("splat", 90)];
    pruneEffects(list, 100);
    assert.deepEqual(list.map((e) => e.startMs), [90]);
  });

  it("flash length follows damage and halves with reduced motion", () => {
    assert.equal(flashMs(0, false), 16); // pistol, 10 damage: 1 frame
    assert.equal(flashMs(14, false), 64); // bazooka: 4 frames
    assert.equal(flashMs(14, true), 32);
  });
});

describe("projectile visuals", () => {
  it("starts at the muzzle and reaches the server position after the blend time", () => {
    const m = { x: 10, y: 10 };
    const t = { x: 110, y: 10 };
    assert.deepEqual(muzzleBlend(m, t, 0), m);
    assert.deepEqual(muzzleBlend(m, t, MUZZLE_BLEND_MS / 2), { x: 60, y: 10 });
    assert.deepEqual(muzzleBlend(m, t, MUZZLE_BLEND_MS), t);
    assert.deepEqual(muzzleBlend(m, t, 5000), t);
    assert.deepEqual(muzzleBlend(null, t, 0), t);
  });

  it("samples the trail from the drawn path", () => {
    const hist: History = [];
    for (let t = 0; t <= 100; t += 10) pushHistory(hist, t, { x: t * 2, y: 0 });
    const pts = trailPoints(hist, 100, 0.08);
    assert.equal(pts.length, 9);
    assert.deepEqual(pts[8], [200, 0]);
    assert.deepEqual(pts[0], [40, 0]); // 80 ms earlier
    assert.ok(Math.abs(trailPoints(hist, 100, 0.0001)[0]![0] - 200) < 0.5);
    assert.deepEqual(trailPoints(hist, 5, 0.5)[0], [0, 0]); // held at the oldest sample
  });

  it("trims history but keeps two samples", () => {
    const hist: History = [];
    for (let t = 0; t < 5000; t += 16) pushHistory(hist, t, { x: t, y: 0 });
    assert.ok(hist.length < 40);
    assert.ok(hist[0]![0] >= 5000 - 16 - 400 - 16);
  });

  it("heading follows the path and keeps the fallback while still", () => {
    const hist: History = [];
    pushHistory(hist, 0, { x: 0, y: 0 });
    assert.equal(headingOf(hist, 0, 1.5), 1.5);
    pushHistory(hist, 30, { x: 0, y: 30 });
    assert.ok(Math.abs(headingOf(hist, 30, 0) - Math.PI / 2) < 1e-9);
  });

  it("caps tracers at 12 per player and 40 overall, dropping the oldest", () => {
    const mk = (id: number, side: "p1" | "p2" | null) => ({ id, side });
    const many = Array.from({ length: 30 }, (_, i) => mk(i, "p1"));
    const kept = capProjectiles(many);
    assert.equal(kept.length, 12);
    assert.equal(kept[0]!.id, 18);
    const both = [
      ...Array.from({ length: 30 }, (_, i) => mk(200 + i, null)),
      ...many,
      ...Array.from({ length: 30 }, (_, i) => mk(100 + i, "p2")),
    ];
    const capped = capProjectiles(both);
    assert.equal(capped.length, 40);
    assert.equal(capped.filter((m) => m.side === "p1").length, 12);
    assert.equal(capped.filter((m) => m.side === "p2").length, 12);
  });
});

describe("rayLength", () => {
  it("is cut by the range, the arena edge and cover", () => {
    assert.equal(rayLength({ x: 100, y: 300 }, { x: 1, y: 0 }, 50, []), 50);
    assert.equal(rayLength({ x: 100, y: 300 }, { x: -1, y: 0 }, 1200, []), 100);
    assert.equal(rayLength({ x: 100, y: 300 }, { x: 1, y: 0 }, 1200, [{ x: 400, y: 280, w: 40, h: 40 }]), 300);
  });
});

describe("screen shake", () => {
  it("scales with damage and never exceeds the 6 px / 200 ms cap", () => {
    assert.equal(startShake(null, 10, 0), null); // light hits do not shake
    assert.deepEqual(startShake(null, 25, 0), { startMs: 0, amp: 2, durMs: 80 });
    for (const damage of [10, 25, 40, 60, Infinity]) {
      const s = startShake(null, damage, 0);
      if (s) {
        assert.ok(s.amp <= SHAKE_CAP_PX);
        assert.ok(s.durMs <= SHAKE_CAP_MS);
      }
    }
    assert.equal(startShake(null, Infinity, 0)!.amp, 6);
  });

  it("decays to nothing within its duration", () => {
    const s = startShake(null, 60, 1000)!;
    assert.equal(shakeAmplitude(s, 1000), 6);
    assert.ok(shakeAmplitude(s, 1090) < 6 * 0.2);
    assert.equal(shakeAmplitude(s, 1000 + s.durMs), 0);
    assert.equal(shakeAmplitude(null, 0), 0);
  });

  it("does not stack: a weaker hit during a strong shake changes nothing", () => {
    const strong = startShake(null, 60, 0)!;
    assert.equal(startShake(strong, 25, 20), strong);
    const again = startShake(strong, 60, 150);
    assert.notEqual(again, strong); // the old one has decayed below a fresh 6 px
    assert.ok(again!.amp <= SHAKE_CAP_PX);
  });

  it("offset never exceeds the amplitude and is zero with reduced motion", () => {
    const s = startShake(null, 60, 0)!;
    for (let t = 0; t < 200; t += 16) {
      const o = shakeOffset(s, t, false);
      assert.ok(Math.hypot(o.x, o.y) <= shakeAmplitude(s, t) + 1e-9);
      assert.deepEqual(shakeOffset(s, t, true), { x: 0, y: 0 });
    }
    assert.deepEqual(shakeOffset(null, 0, false), { x: 0, y: 0 });
  });

  it("only explosions within 300 px shake", () => {
    assert.equal(shakesFromExplosion(14, { x: 0, y: 0 }, { x: 299, y: 0 }), true);
    assert.equal(shakesFromExplosion(14, { x: 0, y: 0 }, { x: 301, y: 0 }), false);
    assert.equal(shakesFromExplosion(0, { x: 0, y: 0 }, { x: 10, y: 0 }), false); // a pistol round does not explode
  });
});

describe("hitSquash", () => {
  it("reaches the damage's squash value at the kit's peak, preserving volume", () => {
    for (const [damage, squash] of [[10, 0.85], [25, 0.75], [40, 0.7], [60, 0.65]] as const) {
      const f = hitSquash(0.1, damage, false);
      assert.ok(Math.abs(f.squashY - squash) < 1e-9, `${damage}`);
      assert.ok(Math.abs(f.squashX * f.squashY - 1) < 1e-9);
      assert.equal(f.expression, "wince");
    }
  });

  it("halves the squash with reduced motion and rests at the end", () => {
    assert.ok(Math.abs(hitSquash(0.1, 60, true).squashY - 0.825) < 1e-9);
    assert.deepEqual(hitSquash(1, 60, false).squashY, 1);
  });
});
