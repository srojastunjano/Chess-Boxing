// Pure, deterministic canvas drawing of the six chess-piece characters. Origin = ground point between the feet.
import { PALETTE, type TeamPalette } from "@chess-boxing/types/palette";
import type { Piece } from "@chess-boxing/types/weapons";
import { drawFace } from "./face";
import { PIECE_SEED, PIECE_SPECS } from "./pieces";
import type { Pose } from "./pose";
import { arm, ellipse, paint, skinFill, stroke, type Env, type Fill } from "./shapes";

const bootFill: Fill = { base: PALETTE.wood, shade: PALETTE.woodShade };
/** How far the arms splay away from the aim direction, so both hands stay visible. */
const ARM_SPLAY = 0.4;

/** Draws a character `size` px tall (the king; other pieces are a little shorter) standing at the origin, facing the viewer. */
export function drawCharacter(
  ctx: CanvasRenderingContext2D,
  piece: Piece,
  team: TeamPalette,
  pose: Pose,
  size: number,
): void {
  const spec = PIECE_SPECS[piece];
  const e: Env = { ctx, u: size, lw: Math.max(size * 0.04, 1.4), team, seed: PIECE_SEED[piece] };
  const { c, r } = spec.head;
  const face = () =>
    drawFace(ctx, c[0] * size, c[1] * size, r * size, pose.expression, pose.blink, e.lw, spec.face);

  ctx.save();
  ctx.translate(0, -pose.lift * size);
  ctx.rotate(pose.lean);
  ctx.scale(pose.squashX, pose.squashY);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  spec.behind?.(e);

  // stubby noodle legs with little rounded feet
  for (const s of [-1, 1]) {
    const x = s * spec.hips;
    stroke(e, [[x, spec.legTop], [x * 1.1, -0.03]], team.shade, 0.065);
    paint(e, { pts: ellipse(x * 1.1 + s * 0.015, -0.028, 0.065, 0.036, 8) }, bootFill, 40 + s);
  }

  paint(e, spec.body, { base: team.base, shade: team.shade, highlight: team.highlight }, 1);
  spec.bodyDecor?.(e);

  // arms reach toward `aim`
  for (const s of [-1, 1] as const) {
    arm(e, [s * spec.shoulder[0], spec.shoulder[1]], pose.aim - s * ARM_SPLAY, spec.armLen, s, 50 + s);
  }

  paint(e, { pts: ellipse(c[0], c[1], r, r * 0.96, 10) }, skinFill, 2);
  if (!spec.faceOverHat) face();
  spec.hat?.(e);
  if (spec.faceOverHat) face();

  ctx.restore();
}

/** Soft ground shadow at the origin; shrinks and fades as the character lifts off. Separate so the arena can depth-sort it. */
export function drawShadow(ctx: CanvasRenderingContext2D, size: number, pose: Pose): void {
  const k = Math.max(0.45, 1 - pose.lift * 1.6);
  ctx.save();
  ctx.fillStyle = PALETTE.ink;
  ctx.globalAlpha = 0.14 * k;
  for (const grow of [1, 0.8, 0.6]) {
    ctx.beginPath();
    ctx.ellipse(0, size * 0.01, size * 0.3 * k * grow * pose.squashX, size * 0.075 * k * grow, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
