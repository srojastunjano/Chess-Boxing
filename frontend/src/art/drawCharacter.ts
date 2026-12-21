// Pure, deterministic canvas drawing of the six chess-piece characters. Origin = ground point between the feet.
import { PALETTE, type TeamPalette } from "@chess-boxing/types/palette";
import type { Piece } from "@chess-boxing/types/weapons";
import { drawFace } from "./face";
import { PIECE_SEED, PIECE_SPECS } from "./pieces";
import type { Pose } from "./pose";
import { arm, ellipse, litEdge, paint, skinFill, stroke, type Env, type Fill, type Pt, type TeamColors } from "./shapes";

const bootFill: Fill = { base: PALETTE.wood, shade: PALETTE.woodShade };
/** How far the arms splay away from the aim direction, so both hands stay visible. */
const ARM_SPLAY = 0.4;

export interface DrawOptions {
  /** Light rim outside the ink outline so the character reads on any ground. Default true. */
  halo?: boolean;
}

/** Halo thickness outside the ink outline, in outline widths. */
const HALO = 0.6;
/** Rim thickness inside the body edge, in outline widths: forest soft, ember hard. */
const RIM_WIDTH = { p1: 0.7, p2: 1 } as const;

/**
 * The colors a character is drawn with. Ember's main fill is the lifted `body` token, with its base as the shade band;
 * forest is unchanged. `motif` fills the leaf, horn and flame shapes.
 */
function look(team: TeamPalette): { colors: TeamColors; motif: Fill; ember: boolean } {
  if (!("body" in team)) {
    return { colors: team, motif: { base: team.highlight, shade: team.base }, ember: false };
  }
  return {
    colors: { base: team.body, shade: team.base, highlight: team.highlight },
    motif: { base: team.highlight, shade: team.shade },
    ember: true,
  };
}

/** Draws a character `size` px tall (the king; other pieces are a little shorter) standing at the origin, facing the viewer. */
export function drawCharacter(
  ctx: CanvasRenderingContext2D,
  piece: Piece,
  team: TeamPalette,
  pose: Pose,
  size: number,
  options: DrawOptions = {},
): void {
  const spec = PIECE_SPECS[piece];
  const { colors, motif, ember } = look(team);
  const lw = Math.max(size * 0.04, 1.4);
  const e: Env = { ctx, u: size, lw, team: colors, seed: PIECE_SEED[piece], ember, motif };
  const { c, r } = spec.head;
  const rimColor = team.highlight;
  const rimWidth = lw * RIM_WIDTH[ember ? "p2" : "p1"];
  const facing = pose.facing ?? 1;

  ctx.save();
  if (pose.alpha !== undefined) ctx.globalAlpha *= pose.alpha;
  ctx.translate((pose.offsetX ?? 0) * size, (pose.offsetY ?? 0) * size - pose.lift * size);
  ctx.rotate(pose.lean);
  ctx.scale(pose.squashX, pose.squashY);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // `halo` is set on the first pass: every part only strokes a wide light silhouette, drawn under the real parts
  const parts = (p: Env) => {
    const face = () =>
      drawFace(ctx, c[0] * size, c[1] * size, r * size, pose.expression, pose.blink, lw, spec.face, pose.dizzyPhase);
    const hat = () => {
      if (!spec.hat) return;
      if (facing > 0 || !spec.asymmetric) return spec.hat(p);
      ctx.save();
      ctx.scale(-1, 1);
      spec.hat({ ...p, flip: -1 });
      ctx.restore();
    };

    spec.behind?.(p);

    // stubby noodle legs with little rounded feet
    for (const s of [-1, 1]) {
      const x = s * spec.hips;
      stroke(p, [[x, spec.legTop], [x * 1.1, -0.03]], p.team.shade, 0.065);
      paint(p, { pts: ellipse(x * 1.1 + s * 0.015, -0.028, 0.065, 0.036, 8) }, bootFill, 40 + s);
    }

    paint(p, spec.body, { base: p.team.base, shade: p.team.shade, highlight: p.team.highlight }, 1);
    litEdge(p, spec.body, 1, rimColor, rimWidth);
    spec.bodyDecor?.(p);
    if (ember) {
      // zig-zag hem over the leg tops
      const { hw, top } = spec.hem;
      const teeth = Array.from({ length: 9 }, (_, i): Pt => [-hw + (i * hw) / 4, i % 2 ? top + 0.07 : top]);
      paint(p, { pts: [...teeth, [hw, top - 0.04], [-hw, top - 0.04]], round: 0.004 }, { base: p.team.base, shade: p.team.shade }, 70);
    }

    // arms reach toward `aim`
    for (const s of [-1, 1] as const) {
      arm(p, [s * spec.shoulder[0], spec.shoulder[1]], pose.aim - s * ARM_SPLAY, spec.armLen, s, 50 + s);
    }

    paint(p, { pts: ellipse(c[0], c[1], r, r * 0.96, 10) }, skinFill, 2);
    if (p.halo === undefined && !spec.faceOverHat) face();
    hat();
    if (p.halo === undefined && spec.faceOverHat) face();
  };

  if (options.halo !== false) parts({ ...e, halo: lw * HALO });
  parts(e);

  ctx.restore();
}

/** Soft ground shadow at the origin; shrinks and fades as the character lifts off. Separate so the arena can depth-sort it. */
export function drawShadow(ctx: CanvasRenderingContext2D, size: number, pose: Pose): void {
  const k = Math.max(0.45, 1 - pose.lift * 1.6);
  ctx.save();
  ctx.translate((pose.offsetX ?? 0) * size, (pose.offsetY ?? 0) * size);
  ctx.fillStyle = PALETTE.ink;
  ctx.globalAlpha = 0.14 * k * (pose.alpha ?? 1);
  for (const grow of [1, 0.8, 0.6]) {
    ctx.beginPath();
    ctx.ellipse(0, size * 0.01, size * 0.3 * k * grow * pose.squashX, size * 0.075 * k * grow, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
