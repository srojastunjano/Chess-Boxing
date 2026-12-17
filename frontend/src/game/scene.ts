import { Actor, Canvas, Circle, Color, type Engine, vec } from "excalibur";
import { WEAPONS } from "@chess-boxing/types/weapons";
import type { ProjectileState } from "../../../types/index";
import { ARENA_HEIGHT, ARENA_WIDTH, COVER_MAX_HP, COVERS, SAFE_ZONE, type PlayerGunState, type Vec2 } from "./arena";
import { needsBlightRedraw } from "./blight";
import {
  BASE_ORIGIN,
  COVER_PAD,
  coverStage,
  drawBase,
  drawBlight,
  drawCover,
  drawGround,
  drawPlayer,
  PLAYER_SPRITE,
  projectileStyle,
  type CoverStage,
} from "./draw";

/** What the scene needs each frame; GunGame keeps the latest copy in a ref. */
export interface SceneView {
  me: PlayerGunState;
  opponent: PlayerGunState;
  /** Locally predicted position of my player (arena px). */
  myPosition: Vec2;
  playerColor: "p1" | "p2";
  coverHp: Record<number, number>;
  projectiles: readonly ProjectileState[];
  /** Radius (px) of the safe circle while the blight is closing in; null when there is none. */
  blightRadius: number | null;
}

/** Opponent smoothing time constant (ms) and the jump distance (px) beyond which it snaps (respawn). */
const OPPONENT_SMOOTH_MS = 40;
const OPPONENT_SNAP_PX = 150;

const Z = { ground: 0, base: 0.5, cover: 1, blight: 1.5, projectile: 2, player: 3 };

function pieceOf(tier: number) {
  return (WEAPONS[tier] ?? WEAPONS[0]!).piece;
}

/** Builds the ground, cover, player and projectile actors; the returned `sync` updates them each frame. */
export function createScene(engine: Engine): (view: SceneView, dtMs: number) => void {
  const ground = new Actor({
    pos: vec(ARENA_WIDTH / 2, ARENA_HEIGHT / 2),
    width: ARENA_WIDTH,
    height: ARENA_HEIGHT,
    z: Z.ground,
  });
  ground.graphics.use(new Canvas({ width: ARENA_WIDTH, height: ARENA_HEIGHT, cache: true, draw: drawGround }));
  engine.add(ground);

  // Each base square is drawn bright while its owner's spawn protection runs and dimmed after.
  const makeBase = (side: "p1" | "p2") => {
    const actor = new Actor({
      pos: vec(BASE_ORIGIN[side].x + SAFE_ZONE / 2, BASE_ORIGIN[side].y + SAFE_ZONE / 2),
      width: SAFE_ZONE,
      height: SAFE_ZONE,
      z: Z.base,
    });
    const graphic = (active: boolean) =>
      new Canvas({ width: SAFE_ZONE, height: SAFE_ZONE, cache: true, draw: (ctx) => drawBase(ctx, side, active) });
    const looks = { active: graphic(true), dimmed: graphic(false) };
    actor.graphics.use(looks.dimmed);
    engine.add(actor);
    return { actor, looks, active: false };
  };
  const bases = { p1: makeBase("p1"), p2: makeBase("p2") };

  // Breakable cover is redrawn per damage stage; each stage's graphic is built once, on first use.
  const covers = COVERS.map((c) => {
    const actor = new Actor({
      pos: vec(c.x + c.w / 2, c.y + c.h / 2),
      width: c.w,
      height: c.h,
      z: Z.cover,
    });
    const stages = new Map<CoverStage, Canvas>();
    const show = (stage: CoverStage) => {
      let g = stages.get(stage);
      if (!g) {
        g = new Canvas({
          width: c.w + COVER_PAD * 2,
          height: c.h + COVER_PAD * 2,
          cache: true,
          draw: (ctx) => drawCover(ctx, c, stage),
        });
        stages.set(stage, g);
      }
      actor.graphics.use(g);
    };
    show(0);
    engine.add(actor);
    return { cover: c, actor, stage: 0 as CoverStage, show };
  });

  const makePlayer = (side: "p1" | "p2") => {
    const actor = new Actor({ pos: vec(0, 0), width: 1, height: 1, z: Z.player });
    const sprite = { piece: "pawn" as ReturnType<typeof pieceOf>, side, hp: 0, isMe: false };
    // Uncached: re-rasterised every frame so the HP bar and piece follow the latest state.
    actor.graphics.use(
      new Canvas({
        width: PLAYER_SPRITE.width,
        height: PLAYER_SPRITE.height,
        draw: (ctx) => drawPlayer(ctx, sprite),
      }),
    );
    // The piece is centred 4px below the canvas centre (HP bar above it); shift so the piece sits on the actor's position.
    actor.graphics.offset = vec(0, -(PLAYER_SPRITE.height / 2 - 32));
    engine.add(actor);
    return { actor, sprite };
  };
  // The blight overlay sits above ground and cover but below projectiles and players. One cached canvas is
  // repainted (flagDirty) only when the radius has moved by a pixel or more.
  let drawnBlight: number | null = null;
  const blight = new Actor({
    pos: vec(ARENA_WIDTH / 2, ARENA_HEIGHT / 2),
    width: ARENA_WIDTH,
    height: ARENA_HEIGHT,
    z: Z.blight,
  });
  const blightGraphic = new Canvas({
    width: ARENA_WIDTH,
    height: ARENA_HEIGHT,
    cache: true,
    draw: (ctx) => {
      if (drawnBlight !== null) drawBlight(ctx, drawnBlight);
    },
  });
  blight.graphics.use(blightGraphic);
  blight.graphics.isVisible = false;
  engine.add(blight);

  const players = { p1: makePlayer("p1"), p2: makePlayer("p2") };

  const projectiles = new Map<number, Actor>();

  return (view, dtMs) => {
    for (const side of ["p1", "p2"] as const) {
      const isMe = side === view.playerColor;
      const state = isMe ? view.me : view.opponent;
      const { actor, sprite } = players[side];
      sprite.piece = pieceOf(state.weaponTier);
      sprite.hp = state.hp;
      sprite.isMe = isMe;
      actor.graphics.isVisible = state.alive;
      const base = bases[side];
      const active = (state.protectionMs ?? 0) > 0;
      if (active !== base.active) {
        base.active = active;
        base.actor.graphics.use(active ? base.looks.active : base.looks.dimmed);
      }
      if (isMe) {
        actor.pos.setTo(view.myPosition.x, view.myPosition.y);
      } else {
        const dx = state.position.x - actor.pos.x;
        const dy = state.position.y - actor.pos.y;
        if (Math.hypot(dx, dy) > OPPONENT_SNAP_PX) {
          actor.pos.setTo(state.position.x, state.position.y);
        } else {
          const k = 1 - Math.exp(-dtMs / OPPONENT_SMOOTH_MS);
          actor.pos.setTo(actor.pos.x + dx * k, actor.pos.y + dy * k);
        }
      }
    }

    if (needsBlightRedraw(drawnBlight, view.blightRadius)) {
      drawnBlight = view.blightRadius;
      blight.graphics.isVisible = drawnBlight !== null;
      blightGraphic.flagDirty();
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
        actor = new Actor({ pos: vec(p.x, p.y), width: radius * 2, height: radius * 2, z: Z.projectile });
        actor.graphics.use(
          new Circle({ radius, color: Color.fromHex(color), strokeColor: Color.fromRGB(0, 0, 0, 0.6), lineWidth: 1 }),
        );
        engine.add(actor);
        projectiles.set(p.id, actor);
      }
      actor.pos.setTo(p.x, p.y);
    }
    for (const [id, actor] of projectiles) {
      if (live.has(id)) continue;
      actor.kill();
      projectiles.delete(id);
    }
  };
}
