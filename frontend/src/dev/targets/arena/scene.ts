// Composes the arena mock: cached ground, cached cover art, depth-sorted covers and characters, then mood.
import { ARENA_HEIGHT as H, ARENA_WIDTH as W, COVERS, P1_SPAWN, P2_SPAWN, type Cover } from "@chess-boxing/types/arena";
import { PALETTE as P } from "@chess-boxing/types/palette";
import type { Piece } from "@chess-boxing/types/weapons";
import { drawCharacter, drawShadow } from "../../../art/drawCharacter";
import { idlePose } from "../../../art/pose";
import { PAD, renderCover, type Stage } from "../../../art/arena/cover";
import { css, rgb } from "../../../art/arena/field";
import { paintGround, vitality } from "../../../art/arena/ground";
import { drawMood, shadowLength, type Phase } from "../../../art/arena/mood";

export interface Opts {
  phase: Phase;
  tier: number;
  stage: Stage;
  rotate: boolean;
  rects: boolean;
}

export interface Cache {
  ground: HTMLCanvasElement;
  covers: { cover: Cover; art: HTMLCanvasElement }[];
  key: string;
}

const SIZE = 64;
const demoTree = COVERS.find((c) => c.kind === "tree" && c.id < COVERS.length / 2)!;
const demoTreeMirror = COVERS.find((c) => c.x === W - demoTree.x - demoTree.w && c.y === H - demoTree.y - demoTree.h)!;
const CHARS: { piece: Piece; team: "p1" | "p2"; x: number; y: number }[] = [
  // inset so the sprite is not clipped by the arena edge in either view; the real spawn is the corner point
  { piece: "king", team: "p1", x: P1_SPAWN.x, y: P1_SPAWN.y - 44 },
  { piece: "queen", team: "p2", x: P2_SPAWN.x, y: P2_SPAWN.y + 44 },
  // standing just north of a tree on each half (the P1 tree and its 180-degree mirror): the canopy overhang must draw over the feet (depth sort by y)
  { piece: "rook", team: "p1", x: demoTree.x + 30, y: demoTree.y - 2 },
  { piece: "pawn", team: "p2", x: demoTreeMirror.x + 30, y: demoTreeMirror.y - 2 },
];

/** Ground is painted once; cover art is re-rendered only when the stage or shadow length changes. */
export function buildCache(prev: Cache | null, o: Opts): Cache {
  const ground = prev?.ground ?? Object.assign(document.createElement("canvas"), { width: W, height: H });
  if (!prev) paintGround(ground.getContext("2d")!);
  const len = shadowLength(o.phase);
  const key = `${o.stage}/${len}`;
  if (prev?.key === key) return prev;
  const covers = COVERS.map((cover) => ({
    cover,
    art: renderCover(cover, o.stage, vitality(cover.x + cover.w / 2, cover.y + cover.h / 2) < 0, len),
  }));
  return { ground, covers, key };
}

export function drawScene(ctx: CanvasRenderingContext2D, cache: Cache, o: Opts, t: number): void {
  // View: positions rotate 180 degrees, art stays upright so the light stays top-left.
  const at = (x: number, y: number, w = 0, h = 0): [number, number] => (o.rotate ? [W - x - w, H - y - h] : [x, y]);
  ctx.save();
  if (o.rotate) ctx.setTransform(-1, 0, 0, -1, W, H);
  ctx.drawImage(cache.ground, 0, 0);
  ctx.restore();

  const items: { y: number; draw: () => void }[] = cache.covers.map(({ cover, art }) => {
    const [x, y] = at(cover.x, cover.y, cover.w, cover.h);
    return { y: y + cover.h, draw: () => ctx.drawImage(art, x - PAD, y - PAD) };
  });
  CHARS.forEach((ch, i) => {
    const [x, y] = at(ch.x, ch.y);
    const pose = idlePose(t * 1000, i * 0.37);
    items.push({
      y,
      draw: () => {
        ctx.save();
        ctx.translate(x, y);
        drawShadow(ctx, SIZE, pose);
        drawCharacter(ctx, ch.piece, P.team[ch.team], pose, SIZE);
        ctx.restore();
      },
    });
  });
  items.sort((a, b) => a.y - b.y).forEach((it) => it.draw());

  if (o.rects) {
    ctx.setLineDash([6, 4]);
    ctx.strokeStyle = css(rgb(P.parchment), 0.9);
    for (const c of COVERS) ctx.strokeRect(...at(c.x, c.y, c.w, c.h), c.w, c.h);
    ctx.setLineDash([]);
  }
  drawMood(ctx, o.phase, o.tier, t);
}
