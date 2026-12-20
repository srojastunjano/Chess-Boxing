import { Actor, Canvas, Circle, Color, type Engine, vec } from "excalibur";
import { WEAPONS } from "@chess-boxing/types/weapons";
import type { ProjectileState } from "../../../types/index";
import { ARENA_HEIGHT, ARENA_WIDTH, COVER_MAX_HP, COVERS, type PlayerGunState, type Vec2 } from "./arena";
import { drawCover, PAD } from "../art/arena/cover";
import { paintGround, vitality } from "../art/arena/ground";
import { coverStage, drawFighter, FIGHTER_SPRITE, projectileStyle, type CoverStage, type Fighter } from "./draw";
import { worldRectToView, worldToView, type Side } from "./view";

/** What the scene needs each frame; GunGame keeps the latest copy in a ref. */
export interface SceneView {
  me: PlayerGunState;
  opponent: PlayerGunState;
  /** Locally predicted position of my player (arena px). */
  myPosition: Vec2;
  coverHp: Record<number, number>;
  projectiles: readonly ProjectileState[];
}

/** Opponent smoothing time constant (ms) and the jump distance (px) beyond which it snaps (respawn). */
const OPPONENT_SMOOTH_MS = 40;
const OPPONENT_SNAP_PX = 150;

/** Gun phase casts long dusk shadows (DESIGN.md 8, mood arc). */
const COVER_SHADOW_LEN = 1.8;

/** Ground is bottom-most, projectiles top-most; covers and characters sort between by their bottom y (feet y for characters). */
const Z = { ground: 0, projectile: 1000 };
const depth = (bottomY: number): number => 1 + bottomY;

/** Below this speed (px/s) a character counts as standing still (no move bounce). */
const MOVING_PX_PER_S = 20;

function pieceOf(tier: number) {
  return (WEAPONS[tier] ?? WEAPONS[0]!).piece;
}

/**
 * Builds the ground, cover, player and projectile actors; the returned `sync` updates them each frame.
 * Everything is placed in view space: for p2 the world is rotated 180 degrees (view.ts) while art stays upright.
 */
export function createScene(engine: Engine, playerColor: Side): (view: SceneView, dtMs: number) => void {
  const ground = new Actor({
    pos: vec(ARENA_WIDTH / 2, ARENA_HEIGHT / 2),
    width: ARENA_WIDTH,
    height: ARENA_HEIGHT,
    z: Z.ground,
  });
  ground.rotation = playerColor === "p2" ? Math.PI : 0;
  ground.graphics.use(new Canvas({ width: ARENA_WIDTH, height: ARENA_HEIGHT, cache: true, draw: paintGround }));
  engine.add(ground);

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
        stages.set(stage, g);
      }
      actor.graphics.use(g);
    };
    show(0);
    engine.add(actor);
    return { cover: c, actor, stage: 0 as CoverStage, show };
  });

  const makePlayer = (side: Side) => {
    const actor = new Actor({ pos: vec(0, 0), width: 1, height: 1 });
    const sprite: Fighter = { piece: pieceOf(0), side, hp: 0, isMe: false, moving: false, timeMs: 0 };
    // Uncached: re-rasterised every frame so the animation, HP bar and piece follow the latest state.
    actor.graphics.use(
      new Canvas({
        width: FIGHTER_SPRITE.width,
        height: FIGHTER_SPRITE.height,
        draw: (ctx) => drawFighter(ctx, sprite),
      }),
    );
    // The feet sit below the canvas centre; shift so they land on the actor's position (the collision centre).
    actor.graphics.offset = vec(0, -(FIGHTER_SPRITE.feetY - FIGHTER_SPRITE.height / 2));
    engine.add(actor);
    return { actor, sprite };
  };
  const players = { p1: makePlayer("p1"), p2: makePlayer("p2") };
  let clockMs = 0;

  const projectiles = new Map<number, Actor>();

  return (view, dtMs) => {
    clockMs += dtMs;
    for (const side of ["p1", "p2"] as const) {
      const isMe = side === playerColor;
      const state = isMe ? view.me : view.opponent;
      const { actor, sprite } = players[side];
      sprite.piece = pieceOf(state.weaponTier);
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
      let actor = projectiles.get(p.id);
      if (!actor) {
        const { radius, color } = projectileStyle(p.weaponTier);
        actor = new Actor({ pos: vec(0, 0), width: radius * 2, height: radius * 2, z: Z.projectile });
        actor.graphics.use(
          new Circle({ radius, color: Color.fromHex(color), strokeColor: Color.fromRGB(0, 0, 0, 0.6), lineWidth: 1 }),
        );
        engine.add(actor);
        projectiles.set(p.id, actor);
      }
      const at = worldToView(p, playerColor);
      actor.pos.setTo(at.x, at.y);
    }
    for (const [id, actor] of projectiles) {
      if (live.has(id)) continue;
      actor.kill();
      projectiles.delete(id);
    }
  };
}
