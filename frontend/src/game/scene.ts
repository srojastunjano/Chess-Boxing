import { Actor, Canvas, Color, type Engine, vec } from "excalibur";
import { WEAPONS } from "@chess-boxing/types/weapons";
import type { ProjectileState } from "../../../types/index";
import {
  ARENA_HEIGHT,
  ARENA_WIDTH,
  COVER_MAX_HP,
  COVERS,
  PLAYER_RADIUS,
  type PlayerGunState,
  type Vec2,
} from "./arena";
import { drawCover, PAD } from "../art/arena/cover";
import { paintGround, vitality } from "../art/arena/ground";
import {
  drawAsh,
  drawFinaleVignette,
  drawFog,
  easeToward,
  finaleBlend,
  moodTints,
  shadowLength,
  vignetteAlpha,
} from "../art/arena/mood";
import type { RGB } from "../art/arena/field";
import { hash } from "../art/shapes";
import { BEAM_MS, SWIPE_MS } from "../art/weapons/specs";
import { coverStage, drawFighter, FIGHTER_SIZE, FIGHTER_SPRITE, type CoverStage, type Fighter } from "./draw";
import {
  addEffect,
  diffState,
  flashMs,
  headingOf,
  HIT_MS,
  hitSquash,
  muzzleBlend,
  NUMBER_MS,
  NUMBER_REDUCED_MS,
  pruneEffects,
  pushHistory,
  rayLength,
  RING_MS,
  shakeOffset,
  shakesFromExplosion,
  SPLAT_MS,
  startShake,
  type Effect,
  type FxEvent,
  type Shake,
  type Snapshot,
} from "./effects";
import { muzzleOffset } from "./hold";
import { drawOverlay, type Tracked } from "./overlay";
import { viewDirToWorld, worldRectToView, worldToView, type Side } from "./view";

/** What the scene needs each frame; GunGame keeps the latest copy in a ref. */
export interface SceneView {
  me: PlayerGunState;
  opponent: PlayerGunState;
  /** Locally predicted position of my player (arena px). */
  myPosition: Vec2;
  coverHp: Record<number, number>;
  projectiles: readonly ProjectileState[];
  /** Where my crosshair is (world coordinates); my weapon aims at it. */
  aim: Vec2;
}

/** Opponent smoothing time constant (ms) and the jump distance (px) beyond which it snaps (respawn). */
const OPPONENT_SMOOTH_MS = 40;
const OPPONENT_SNAP_PX = 150;

/** Gun phase casts long dusk shadows (DESIGN.md 8, mood arc). */
const COVER_SHADOW_LEN = shadowLength("gun");

/**
 * Ground is bottom-most, then the ground-level fog; projectiles are above everything that sorts by depth, then ash,
 * then the finale vignette on top. Covers and characters sort between by their bottom y (feet y for characters).
 */
const Z = { ground: 0, fog: 0.5, ash: 999, projectile: 1000, vignette: 2000 };

/** The displayed highest tier eases toward the real one (ms) so the world darkens smoothly when someone ranks up. */
const MOOD_EASE_MS = 900;

const tintOf = (c: RGB): Color => new Color(c[0], c[1], c[2], 1);
const depth = (bottomY: number): number => 1 + bottomY;

/** Below this speed (px/s) a character counts as standing still (no move bounce). */
const MOVING_PX_PER_S = 20;

/** The opponent's weapon keeps pointing where they last shot for this long, then turns back toward me. */
const OPPONENT_AIM_HOLD_MS = 1500;
/** Splats and flashes on a body land at about chest height (px above the feet); damage numbers float higher. */
const BODY_LIFT_PX = 20;
const NUMBER_LIFT_PX = FIGHTER_SIZE * 0.9;
/** The knife's hit lands this far into its swipe (W6), so the swipe starts that much before the hit shows. */
const SWIPE_HIT_MS = 70;

function pieceOf(tier: number) {
  return (WEAPONS[tier] ?? WEAPONS[0]!).piece;
}

/**
 * Builds the ground, cover, player and effects actors; the returned `sync` updates them each frame.
 * Everything is placed in view space: for p2 the world is rotated 180 degrees (view.ts) while art stays upright.
 * Shots, hits and impacts are derived here from successive server states (effects.ts); nothing extra is sent.
 */
export function createScene(
  engine: Engine,
  playerColor: Side,
  reducedMotion = false,
): (view: SceneView, dtMs: number) => void {
  // Mood (DESIGN.md 8, E4-E6). Excalibur draws canvases with normal blending, so the grade and darkening are
  // multiply tints on each graphic (identical to a multiply fill): the world (ground, fog, cover) takes the full amount,
  // characters and projectiles/VFX half, and nothing is redrawn over the depth-sorted covers and characters.
  let worldTint = tintOf(moodTints(1).world);
  let actorTint = tintOf(moodTints(1).actors);
  let moodTier: number | null = null;
  let finale = 0;

  const ground = new Actor({
    pos: vec(ARENA_WIDTH / 2, ARENA_HEIGHT / 2),
    width: ARENA_WIDTH,
    height: ARENA_HEIGHT,
    z: Z.ground,
  });
  ground.rotation = playerColor === "p2" ? Math.PI : 0;
  const groundArt = new Canvas({ width: ARENA_WIDTH, height: ARENA_HEIGHT, cache: true, draw: paintGround });
  groundArt.tint = worldTint;
  ground.graphics.use(groundArt);
  engine.add(ground);

  // Low fog just above the ground, under covers and characters; ellipses are world-anchored so p2 sees them rotated.
  const fog = new Actor({ pos: vec(ARENA_WIDTH / 2, ARENA_HEIGHT / 2), width: ARENA_WIDTH, height: ARENA_HEIGHT, z: Z.fog });
  const fogArt = new Canvas({
    width: ARENA_WIDTH,
    height: ARENA_HEIGHT,
    draw: (ctx) => drawFog(ctx, reducedMotion ? 0 : clockMs / 1000, (p) => worldToView(p, playerColor)),
  });
  fogArt.tint = worldTint;
  fog.graphics.use(fogArt);
  engine.add(fog);

  // Cover art overhangs its rect by PAD. Breakable cover is redrawn per damage stage; each stage's graphic is built
  // once, on first use. One shared ground field decides living vs charred look from the vitality sign at the cover's center.
  const covers = COVERS.map((c) => {
    const r = worldRectToView(c, playerColor);
    const actor = new Actor({
      pos: vec(r.x + r.w / 2, r.y + r.h / 2),
      width: c.w,
      height: c.h,
      z: depth(r.y + r.h),
    });
    const blight = vitality(c.x + c.w / 2, c.y + c.h / 2) < 0;
    const stages = new Map<CoverStage, Canvas>();
    const show = (stage: CoverStage) => {
      let g = stages.get(stage);
      if (!g) {
        g = new Canvas({
          width: c.w + PAD * 2,
          height: c.h + PAD * 2,
          cache: true,
          draw: (ctx) => {
            ctx.translate(PAD, PAD);
            drawCover(ctx, c, stage, blight, COVER_SHADOW_LEN);
          },
        });
        g.tint = worldTint;
        stages.set(stage, g);
      }
      actor.graphics.use(g);
    };
    show(0);
    engine.add(actor);
    return { cover: c, actor, stage: 0 as CoverStage, show, stages };
  });

  const makePlayer = (side: Side) => {
    const actor = new Actor({ pos: vec(0, 0), width: 1, height: 1 });
    const sprite: Fighter = { piece: pieceOf(0), side, hp: 0, isMe: false, moving: false, tier: 0, aim: 0, hit: null, timeMs: 0 };
    // Uncached: re-rasterised every frame so the animation, HP bar and piece follow the latest state.
    const art = new Canvas({
      width: FIGHTER_SPRITE.width,
      height: FIGHTER_SPRITE.height,
      draw: (ctx) => drawFighter(ctx, sprite),
    });
    art.tint = actorTint;
    actor.graphics.use(art);
    // The feet sit below the canvas centre; shift so they land on the actor's position (the collision centre).
    actor.graphics.offset = vec(0, -(FIGHTER_SPRITE.feetY - FIGHTER_SPRITE.height / 2));
    engine.add(actor);
    return { actor, sprite, art };
  };
  const players = { p1: makePlayer("p1"), p2: makePlayer("p2") };
  let clockMs = 0;

  const opponentSide: Side = playerColor === "p1" ? "p2" : "p1";
  const tracked = new Map<number, Tracked>();
  const effects: Effect[] = [];
  const opponentAim = { rad: 0, untilMs: -1 };
  const hitAt: Record<Side, { startMs: number; damage: number } | null> = { p1: null, p2: null };
  let shake: Shake | null = null;
  let last: { me: PlayerGunState; opponent: PlayerGunState; projectiles: readonly ProjectileState[] } | null = null;

  // One full-arena canvas above everything: tracers with trails and the short-lived effects, drawn in view space.
  const overlay = new Actor({ pos: vec(ARENA_WIDTH / 2, ARENA_HEIGHT / 2), width: ARENA_WIDTH, height: ARENA_HEIGHT, z: Z.projectile });
  const overlayArt = new Canvas({
    width: ARENA_WIDTH,
    height: ARENA_HEIGHT,
    draw: (ctx) => drawOverlay(ctx, [...tracked.values()], effects, clockMs, reducedMotion),
  });
  overlayArt.tint = actorTint;
  overlay.graphics.use(overlayArt);
  engine.add(overlay);

  // Finale only: drifting ash above the characters, and the pulsing vignette above everything (E6; HUD is HTML, outside).
  const screenLayer = (z: number, draw: (ctx: CanvasRenderingContext2D) => void) => {
    const a = new Actor({ pos: vec(ARENA_WIDTH / 2, ARENA_HEIGHT / 2), width: ARENA_WIDTH, height: ARENA_HEIGHT, z });
    a.graphics.use(new Canvas({ width: ARENA_WIDTH, height: ARENA_HEIGHT, draw }));
    a.graphics.isVisible = false;
    engine.add(a);
    return a;
  };
  const ash = screenLayer(Z.ash, (ctx) => drawAsh(ctx, reducedMotion ? 0 : clockMs / 1000, finale));
  const vignette = screenLayer(Z.vignette, (ctx) =>
    drawFinaleVignette(ctx, vignetteAlpha(finale, clockMs / 1000, reducedMotion)),
  );

  /** Re-tint every graphic when the displayed tier moved (covers build their stage graphics lazily with the current tint). */
  const updateMood = (targetTier: number, dtMs: number): void => {
    const next = moodTier === null || reducedMotion ? targetTier : easeToward(moodTier, targetTier, dtMs, MOOD_EASE_MS);
    if (next === moodTier) return;
    moodTier = next;
    finale = finaleBlend(next);
    const tints = moodTints(next);
    worldTint = tintOf(tints.world);
    actorTint = tintOf(tints.actors);
    groundArt.tint = worldTint;
    fogArt.tint = worldTint;
    for (const entry of covers) for (const g of entry.stages.values()) g.tint = worldTint;
    players.p1.art.tint = actorTint;
    players.p2.art.tint = actorTint;
    overlayArt.tint = actorTint;
    ash.graphics.isVisible = finale > 0;
    vignette.graphics.isVisible = finale > 0;
  };

  /** Weapon aim in view space (radians): mine follows the crosshair; the opponent's follows their last shot, else points at me. */
  const aimOf = (side: Side, view: SceneView): number => {
    const mine = players[playerColor].actor.pos;
    if (side === playerColor) {
      const cross = worldToView(view.aim, playerColor);
      return Math.atan2(cross.y - mine.y, cross.x - mine.x);
    }
    if (clockMs < opponentAim.untilMs) return opponentAim.rad;
    const theirs = players[side].actor.pos;
    return Math.atan2(mine.y - theirs.y, mine.x - theirs.x);
  };

  /** Gun muzzle in view space for weapon `tier` held by `side` (rest geometry, so it never shifts with animation). */
  const muzzleOf = (side: Side, tier: number, view: SceneView) => {
    const aim = aimOf(side, view);
    const off = muzzleOffset(pieceOf(tier), tier, aim, FIGHTER_SIZE);
    const feet = players[side].actor.pos;
    return { x: feet.x + off.x, y: feet.y + off.y, aim };
  };

  const add = (kind: Effect["kind"], tier: number, x: number, y: number, durMs: number, extra: Partial<Effect> = {}) =>
    addEffect(effects, { kind, startMs: clockMs, durMs, x, y, rot: 0, tier, size: 0, key: "", ...extra });

  const apply = (ev: FxEvent, view: SceneView): void => {
    if (ev.type === "shot") {
      if (ev.dir && ev.side === opponentSide) {
        const d = viewDirToWorld(ev.dir, playerColor); // the rotation is its own inverse: world direction to view direction
        opponentAim.rad = Math.atan2(d.y, d.x);
        opponentAim.untilMs = clockMs + OPPONENT_AIM_HOLD_MS;
      }
      const weapon = WEAPONS[ev.tier]!;
      const m = muzzleOf(ev.side, ev.tier, view);
      const feet = players[ev.side].actor.pos;
      if (weapon.kind !== "melee") add("flash", ev.tier, m.x, m.y, flashMs(ev.tier, reducedMotion), { rot: m.aim });
      if (weapon.kind === "hitscan") {
        const from = ev.side === playerColor ? view.me.position : view.opponent.position;
        const world = viewDirToWorld({ x: Math.cos(m.aim), y: Math.sin(m.aim) }, playerColor);
        const covers = COVERS.filter((c) => (view.coverHp[c.id] ?? 1) > 0);
        let len = rayLength(from, world, weapon.range, covers);
        if (ev.target) len = Math.min(len, Math.hypot(ev.target.x - from.x, ev.target.y - from.y) - PLAYER_RADIUS);
        add("beam", ev.tier, m.x, m.y, BEAM_MS, { rot: m.aim, size: Math.max(0, len - Math.hypot(m.x - feet.x, m.y - feet.y)) });
      } else if (weapon.kind === "melee") {
        add("swipe", ev.tier, feet.x, feet.y - BODY_LIFT_PX, SWIPE_MS, { rot: m.aim, size: weapon.range, startMs: clockMs - SWIPE_HIT_MS });
      }
    } else if (ev.type === "spawn") {
      // W7: the tracer starts at the muzzle and slides onto the server position (see muzzleBlend); the server spawn is unchanged.
      const m = muzzleOf(ev.side, ev.tier, view);
      const d = ev.dir ? viewDirToWorld(ev.dir, playerColor) : null;
      tracked.set(ev.id, {
        id: ev.id,
        side: ev.side,
        tier: ev.tier,
        bornMs: clockMs,
        muzzle: { x: m.x, y: m.y },
        heading: d ? Math.atan2(d.y, d.x) : m.aim,
        hist: [],
      });
    } else if (ev.type === "hit") {
      // A kill respawns the victim elsewhere, so the effects stay where they fell; otherwise they follow the drawn body.
      const feet = ev.killed ? worldToView(ev.at, playerColor) : players[ev.victim].actor.pos;
      if (!ev.killed) hitAt[ev.victim] = { startMs: clockMs, damage: ev.damage };
      add("number", ev.tier, feet.x, feet.y - NUMBER_LIFT_PX, reducedMotion ? NUMBER_REDUCED_MS : NUMBER_MS, { key: ev.victim });
      if (ev.splat) add("splat", ev.tier, feet.x, feet.y - BODY_LIFT_PX, SPLAT_MS);
      if (ev.victim === playerColor) shake = startShake(shake, ev.damage, clockMs);
    } else {
      const at = worldToView(ev.at, playerColor);
      add("splat", ev.tier, at.x, ev.contact ? at.y - BODY_LIFT_PX : at.y, SPLAT_MS);
      const splash = WEAPONS[ev.tier]?.splashRadius;
      if (splash) add("ring", ev.tier, at.x, at.y, RING_MS, { size: splash });
      if (shakesFromExplosion(ev.tier, ev.at, view.me.position)) shake = startShake(shake, WEAPONS[ev.tier]!.damage, clockMs);
    }
  };

  const snapshotOf = (v: NonNullable<typeof last>): Snapshot =>
    playerColor === "p1"
      ? { p1: v.me, p2: v.opponent, projectiles: v.projectiles }
      : { p1: v.opponent, p2: v.me, projectiles: v.projectiles };

  return (view, dtMs) => {
    clockMs += dtMs;
    // Highest tier either player has reached (weaponTier is 0-based, the art bible's tiers are 1..16).
    updateMood(Math.max(view.me.weaponTier, view.opponent.weaponTier) + 1, dtMs);
    if (!last || last.me !== view.me || last.opponent !== view.opponent || last.projectiles !== view.projectiles) {
      const next = { me: view.me, opponent: view.opponent, projectiles: view.projectiles };
      if (last) for (const ev of diffState(snapshotOf(last), snapshotOf(next))) apply(ev, view);
      last = next;
    }
    pruneEffects(effects, clockMs);
    for (const side of ["p1", "p2"] as const) {
      const isMe = side === playerColor;
      const state = isMe ? view.me : view.opponent;
      const { actor, sprite } = players[side];
      sprite.piece = pieceOf(state.weaponTier);
      sprite.tier = state.weaponTier;
      sprite.hp = state.hp;
      sprite.isMe = isMe;
      sprite.timeMs = clockMs;
      actor.graphics.isVisible = state.alive;
      const prevX = actor.pos.x;
      const prevY = actor.pos.y;
      const target = worldToView(isMe ? view.myPosition : state.position, playerColor);
      if (isMe) {
        actor.pos.setTo(target.x, target.y);
      } else {
        const dx = target.x - actor.pos.x;
        const dy = target.y - actor.pos.y;
        if (Math.hypot(dx, dy) > OPPONENT_SNAP_PX) {
          actor.pos.setTo(target.x, target.y);
        } else {
          const k = 1 - Math.exp(-dtMs / OPPONENT_SMOOTH_MS);
          actor.pos.setTo(actor.pos.x + dx * k, actor.pos.y + dy * k);
        }
      }
      sprite.moving = dtMs > 0 && (Math.hypot(actor.pos.x - prevX, actor.pos.y - prevY) * 1000) / dtMs > MOVING_PX_PER_S;
      actor.z = depth(actor.pos.y);
      sprite.aim = aimOf(side, view);
      const hit = hitAt[side];
      const progress = hit ? (clockMs - hit.startMs) / HIT_MS : 1;
      sprite.hit = hit && progress < 1 ? hitSquash(progress, hit.damage, reducedMotion) : null;
    }

    for (const entry of covers) {
      const { cover } = entry;
      if (cover.kind === "wall") continue;
      const hp = view.coverHp[cover.id] ?? COVER_MAX_HP[cover.kind];
      entry.actor.graphics.isVisible = hp > 0;
      if (hp <= 0) continue;
      const stage = coverStage(hp, COVER_MAX_HP[cover.kind]);
      if (stage !== entry.stage) {
        entry.stage = stage;
        entry.show(stage);
      }
    }

    const live = new Set<number>();
    for (const p of view.projectiles) {
      live.add(p.id);
      let t = tracked.get(p.id);
      if (!t) {
        t = { id: p.id, side: null, tier: p.weaponTier, bornMs: clockMs, muzzle: null, heading: 0, hist: [] };
        tracked.set(p.id, t);
      }
      pushHistory(t.hist, clockMs, muzzleBlend(t.muzzle, worldToView(p, playerColor), clockMs - t.bornMs));
      t.heading = headingOf(t.hist, clockMs, t.heading);
    }
    for (const id of tracked.keys()) if (!live.has(id)) tracked.delete(id);

    // Shake moves the arena view only; the HTML crosshair is outside the canvas and stays put.
    const o = shakeOffset(shake, clockMs, reducedMotion);
    engine.currentScene.camera.pos = vec(ARENA_WIDTH / 2 + o.x, ARENA_HEIGHT / 2 + o.y);
  };
}
