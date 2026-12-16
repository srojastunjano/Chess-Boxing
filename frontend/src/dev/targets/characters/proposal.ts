// Proposal overlays for characters.md. Drawn on top of the real kit; nothing here changes frontend/src/art.
import { PALETTE, type TeamId, type TeamPalette } from "@chess-boxing/types/palette";
import type { Piece } from "@chess-boxing/types/weapons";
import { PIECE_SPECS } from "../../../art/pieces";
import { ellipse, paint, skinFill, type Env, type Fill, type Pt, type Shape } from "../../../art/shapes";

const mix = (a: string, b: string, t: number): string =>
  "#" + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, "0")).join("");

/** Proposed ember fills: body lifted halfway to the highlight (main fill about 2:1 against forest), old base becomes the shade band. Forest is unchanged. */
export function proposedTeam(id: TeamId): TeamPalette {
  if (id === "p1") return PALETTE.team.p1;
  const t = PALETTE.team.p2;
  return { ...t, base: mix(t.base, t.highlight, 0.5), shade: t.base } as unknown as TeamPalette; // mixed hex is wider than the token literals
}

const mirror = (pts: Pt[]): Pt[] => pts.map(([x, y]) => [-x, y] as Pt);

/** Hem half-width per piece, and its top y, in units of size. */
const HEM = { pawn: [0.18, -0.12], rook: [0.22, -0.11] } as const;

type MotifPiece = keyof typeof HEM;

/** Motif shapes per team and piece. `shapes` are paint()ed in the team fill; `veins` are thin highlight lines. */
function motif(id: TeamId, piece: MotifPiece, fill: Fill): { shape: Shape; fill: Fill }[] {
  const round = (pts: Pt[]): Shape => ({ pts, round: 0.008 });
  if (id === "p1") {
    return piece === "pawn"
      ? [{ shape: round([[-0.17, -0.585], [-0.185, -0.67], [-0.12, -0.75], [0, -0.78], [0.12, -0.77], [0.22, -0.81], [0.31, -0.87], [0.27, -0.78], [0.19, -0.7], [0.17, -0.585], [0, -0.62]]), fill }]
      : [-0.12, 0, 0.12].map((x) => ({ shape: { pts: ellipse(x, x === 0 ? -0.95 : -0.92, 0.055, 0.08, 8) }, fill }));
  }
  const horn: Pt[] = [[-0.15, -0.64], [-0.19, -0.77], [-0.3, -0.88], [-0.24, -0.7], [-0.19, -0.58]];
  const flame: Pt[] = [[-0.2, -0.8], [-0.17, -0.99], [-0.1, -0.86], [-0.05, -1.02], [0, -0.86], [0.05, -1.02], [0.1, -0.86], [0.17, -0.99], [0.2, -0.8]];
  const horns = piece === "pawn" ? [horn, mirror(horn)] : [flame];
  return horns.map((pts) => ({ shape: round(pts), fill }));
}

/** Draws the proposed shape motif, zig-zag hem (ember) and lit-edge rim for a pawn or rook. Origin = ground point. */
export function drawMotif(ctx: CanvasRenderingContext2D, piece: MotifPiece, id: TeamId, size: number): void {
  const team = proposedTeam(id);
  const e: Env = { ctx, u: size, lw: Math.max(size * 0.04, 1.4), team, seed: 9 };
  const fill: Fill = id === "p1" ? { base: team.highlight, shade: team.base } : { base: team.highlight, shade: team.shade };
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  // rim: the lit (upper-left) edge of the body, just inside the outline
  const edge = PIECE_SPECS[piece].body.pts.filter(([x, y]) => x <= 0 && y < -0.2).sort((a, b) => b[1] - a[1]);
  ctx.beginPath();
  edge.forEach(([x, y], i) => ctx[i ? "lineTo" : "moveTo"]((x + 0.02) * size, (y + 0.02) * size));
  ctx.strokeStyle = id === "p1" ? PALETTE.team.p1.highlight : PALETTE.team.p2.highlight;
  ctx.lineWidth = e.lw * (id === "p1" ? 0.7 : 1);
  ctx.stroke();
  motif(id, piece, fill).forEach(({ shape, fill: f }, i) => paint(e, shape, f, 60 + i));
  if (id === "p2") {
    const [hw, top] = HEM[piece];
    const teeth = Array.from({ length: 9 }, (_, i): Pt => [-hw + (i * hw) / 4, i % 2 ? top + 0.07 : top]);
    paint(e, { pts: [...teeth, [hw, top - 0.04], [-hw, top - 0.04]], round: 0.004 }, { base: team.base, shade: team.shade }, 70);
  }
  ctx.restore();
}

/** Proposed KO / dizzy eyes drawn over a neutral face; `size` is the character size in px. */
export function drawEyes(ctx: CanvasRenderingContext2D, piece: Piece, kind: "ko" | "dizzy", size: number): void {
  const { c, r } = PIECE_SPECS[piece].head;
  const hr = r * size;
  const er = Math.max(hr * 0.14, size * 0.02);
  ctx.save();
  ctx.lineCap = "round";
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = Math.max(size * (kind === "ko" ? 0.028 : 0.018), 1);
  for (const s of [-1, 1]) {
    const x = c[0] * size + s * hr * 0.36;
    const y = c[1] * size + hr * PIECE_SPECS[piece].face.eyeY;
    ctx.fillStyle = skinFill.base;
    ctx.beginPath();
    ctx.arc(x, y, er * 2.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    if (kind === "ko") {
      ctx.moveTo(x - er * 1.4, y - er * 1.4);
      ctx.lineTo(x + er * 1.4, y + er * 1.4);
      ctx.moveTo(x + er * 1.4, y - er * 1.4);
      ctx.lineTo(x - er * 1.4, y + er * 1.4);
    } else {
      for (let a = 0; a <= Math.PI * 4; a += 0.3) {
        const rr = (a / (Math.PI * 4)) * er * 2.1 * (s < 0 ? 1 : -1);
        ctx[a ? "lineTo" : "moveTo"](x + Math.cos(a) * rr, y + Math.sin(a) * rr);
      }
    }
    ctx.stroke();
  }
  ctx.restore();
}
