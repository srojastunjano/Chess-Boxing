// Per-piece silhouettes. All coordinates are in units of `size`, origin on the ground between the feet, y up is negative.
import { PALETTE } from "@chess-boxing/types/palette";
import type { Piece } from "@chess-boxing/types/weapons";
import { ellipse, paint, stroke, teamFill, type Env, type Fill, type Pt, type Shape } from "./shapes";
import type { FaceLayout } from "./face";

export interface PieceSpec {
  body: Shape;
  /** Half the distance between the legs, and the y where the legs start. */
  hips: number;
  legTop: number;
  /** Right shoulder (the left one is mirrored) and arm length. */
  shoulder: Pt;
  armLen: number;
  head: { c: Pt; r: number };
  face: FaceLayout;
  /** Drawn before the legs and body (cape, hair). */
  behind?: (e: Env) => void;
  /** Drawn over the body, under the arms. */
  bodyDecor?: (e: Env) => void;
  /** Drawn over the head (hats, helmets). */
  hat?: (e: Env) => void;
  /** Draw the face after the hat, for helmets the face peeks out from under. */
  faceOverHat?: boolean;
  /** The hat is mirrored with `pose.facing` (muzzle, mane). */
  asymmetric?: boolean;
  /** Half-width and top y of the ember zig-zag hem over the leg tops. */
  hem: { hw: number; top: number };
}

const gold: Fill = { base: PALETTE.earth.hayGold, shade: PALETTE.wood, highlight: PALETTE.parchment };
const hair: Fill = { base: PALETTE.wood, shade: PALETTE.woodShade };
const mirror = (pts: Pt[]): Pt[] => pts.map(([x, y]) => [-x, y] as Pt);
const round = (pts: Pt[], r = 0.008): Shape => ({ pts, round: r });
const ball = (cx: number, cy: number, r: number): Shape => ({ pts: ellipse(cx, cy, r, r, 8) });

const PAWN: PieceSpec = {
  body: {
    pts: [[-0.18, -0.11], [0, -0.085], [0.18, -0.11], [0.17, -0.22], [0.1, -0.33], [0, -0.36], [-0.1, -0.33], [-0.17, -0.22]],
  },
  hips: 0.075,
  legTop: -0.12,
  hem: { hw: 0.18, top: -0.12 },
  shoulder: [0.15, -0.29],
  armLen: 0.17,
  head: { c: [0, -0.52], r: 0.17 },
  face: { eyeY: 0.1, mouthY: 0.52 },
  bodyDecor(e) {
    // little collar ring
    paint(e, { pts: ellipse(0, -0.355, 0.12, 0.035, 10) }, teamFill(e.team), 20);
  },
  hat(e) {
    // bowl-cut fringe and a sprout tuft
    paint(e, { pts: [[-0.165, -0.57], [-0.16, -0.64], [-0.09, -0.69], [0.02, -0.7], [0.11, -0.67], [0.16, -0.61], [0.165, -0.57], [0.08, -0.615], [-0.02, -0.6], [-0.1, -0.615]] }, hair, 30);
    paint(e, { pts: [[-0.04, -0.68], [-0.02, -0.74], [0.03, -0.75], [0.05, -0.7], [0.03, -0.665]] }, hair, 31);
    if (e.ember) {
      // two swept horns at the temples
      const horn: Pt[] = [[-0.15, -0.64], [-0.19, -0.77], [-0.3, -0.88], [-0.24, -0.7], [-0.19, -0.58]];
      paint(e, round(horn), e.motif, 60);
      paint(e, round(mirror(horn)), e.motif, 61);
    } else {
      // leaf cap over the fringe, the tip curling up and to the right
      paint(e, round([[-0.17, -0.585], [-0.185, -0.67], [-0.12, -0.75], [0, -0.78], [0.12, -0.77], [0.22, -0.81], [0.31, -0.87], [0.27, -0.78], [0.19, -0.7], [0.17, -0.585], [0, -0.62]]), e.motif, 60);
    }
  },
};

const KNIGHT: PieceSpec = {
  body: {
    pts: [[-0.17, -0.11], [0, -0.09], [0.17, -0.11], [0.18, -0.2], [0.14, -0.34], [0, -0.38], [-0.14, -0.34], [-0.18, -0.2]],
  },
  hips: 0.08,
  legTop: -0.12,
  hem: { hw: 0.165, top: -0.125 },
  shoulder: [0.15, -0.32],
  armLen: 0.19,
  head: { c: [0, -0.54], r: 0.17 },
  face: { eyeY: 0.32, mouthY: 0.7 },
  faceOverHat: true,
  asymmetric: true,
  hat(e) {
    const t = teamFill(e.team);
    // floppy mane tuft down the back of the head: round-tipped for forest, flame-shaped for ember
    const mane: Shape = e.ember
      ? round([[-0.06, -0.76], [-0.13, -0.88], [-0.17, -0.8], [-0.26, -0.85], [-0.25, -0.73], [-0.34, -0.7], [-0.27, -0.62], [-0.35, -0.54], [-0.26, -0.5], [-0.2, -0.55], [-0.18, -0.62]], 0.004)
      : { pts: [[-0.06, -0.76], [-0.14, -0.84], [-0.2, -0.8], [-0.27, -0.74], [-0.25, -0.66], [-0.31, -0.6], [-0.27, -0.5], [-0.2, -0.55], [-0.18, -0.62]] };
    paint(e, mane, { base: e.team.highlight, shade: e.team.shade }, 30);
    // upright ears: leaf-shaped for forest, notched tips for ember
    if (e.ember) {
      paint(e, round([[-0.14, -0.7], [-0.17, -0.86], [-0.135, -0.82], [-0.105, -0.9], [-0.085, -0.8], [-0.05, -0.76]], 0.004), t, 31);
      paint(e, round([[0, -0.74], [0.01, -0.87], [0.04, -0.83], [0.065, -0.91], [0.08, -0.8], [0.09, -0.74]], 0.004), t, 32);
    } else {
      paint(e, { pts: [[-0.14, -0.7], [-0.17, -0.8], [-0.13, -0.88], [-0.085, -0.82], [-0.05, -0.75]] }, t, 31);
      paint(e, { pts: [[0, -0.74], [0, -0.82], [0.04, -0.9], [0.09, -0.82], [0.09, -0.74]] }, t, 32);
    }
    // horse-head hood with a long muzzle; the face peeks out underneath
    paint(e, { pts: [[-0.19, -0.55], [-0.21, -0.64], [-0.12, -0.74], [0, -0.77], [0.1, -0.74], [0.22, -0.68], [0.33, -0.63], [0.42, -0.58], [0.43, -0.48], [0.35, -0.44], [0.26, -0.51], [0.14, -0.56], [0, -0.57]] }, t, 33);
    paint(e, { pts: ellipse(0.36, -0.51, 0.055, 0.05, 8) }, { base: e.team.highlight, shade: e.team.shade }, 34);
    paint(e, { pts: ellipse(0.39, -0.51, 0.012, 0.012, 6) }, { base: PALETTE.ink, shade: PALETTE.ink }, 35);
  },
};

const BISHOP: PieceSpec = {
  body: {
    pts: [[-0.21, -0.1], [0, -0.075], [0.21, -0.1], [0.2, -0.19], [0.14, -0.34], [0.1, -0.42], [0, -0.44], [-0.1, -0.42], [-0.14, -0.34], [-0.2, -0.19]],
  },
  hips: 0.085,
  legTop: -0.11,
  hem: { hw: 0.2, top: -0.12 },
  shoulder: [0.13, -0.38],
  armLen: 0.2,
  head: { c: [0, -0.57], r: 0.15 },
  face: { eyeY: 0.1, mouthY: 0.52 },
  bodyDecor(e) {
    // long stole down the robe
    stroke(e, [[0, -0.43], [0, -0.1]], PALETTE.earth.hayGold, 0.06);
  },
  hat(e) {
    // pointed egg mitre; ember forks the tip
    const mitre: Shape = e.ember
      ? round([[-0.165, -0.64], [-0.18, -0.74], [-0.13, -0.86], [-0.09, -0.95], [0, -0.86], [0.09, -0.95], [0.13, -0.86], [0.18, -0.74], [0.165, -0.64], [0, -0.62]], 0.012)
      : { pts: [[-0.165, -0.64], [-0.18, -0.74], [-0.12, -0.86], [0, -0.95], [0.12, -0.86], [0.18, -0.74], [0.165, -0.64], [0, -0.62]] };
    paint(e, mitre, teamFill(e.team), 30);
    stroke(e, [[-0.165, -0.65], [0, -0.62], [0.165, -0.65]], PALETTE.earth.hayGold, 0.03);
    // the diagonal slit
    stroke(e, [[-0.07, -0.71], [0.07, -0.81]], PALETTE.ink, 0.02);
    // forest: a round leaf curling off the tip
    if (!e.ember) paint(e, { pts: [[0.02, -0.93], [0.05, -0.97], [0.12, -0.975], [0.14, -0.945], [0.09, -0.92]] }, e.motif, 60);
    paint(e, ball(0, e.ember ? -0.89 : -0.94, 0.024), gold, 31);
  },
};

const ROOK: PieceSpec = {
  body: {
    round: 0.025,
    pts: [[-0.22, -0.09], [0.22, -0.09], [0.2, -0.3], [0.25, -0.33], [0.25, -0.44], [-0.25, -0.44], [-0.25, -0.33], [-0.2, -0.3]],
  },
  hips: 0.1,
  legTop: -0.11,
  hem: { hw: 0.22, top: -0.11 },
  shoulder: [0.23, -0.38],
  armLen: 0.2,
  head: { c: [0, -0.57], r: 0.16 },
  face: { eyeY: 0.12, mouthY: 0.54 },
  bodyDecor(e) {
    const brick = e.team.shade;
    stroke(e, [[-0.18, -0.21], [0.18, -0.21]], brick, 0.012);
    stroke(e, [[-0.07, -0.3], [-0.07, -0.21]], brick, 0.012);
    stroke(e, [[0.08, -0.21], [0.08, -0.12]], brick, 0.012);
  },
  hat(e) {
    // crenellated battlement helmet
    paint(e, { round: 0.012, pts: [[-0.2, -0.62], [-0.2, -0.88], [-0.105, -0.88], [-0.105, -0.8], [-0.05, -0.8], [-0.05, -0.88], [0.05, -0.88], [0.05, -0.8], [0.105, -0.8], [0.105, -0.88], [0.2, -0.88], [0.2, -0.62], [0, -0.6]] }, teamFill(e.team), 30);
    stroke(e, [[-0.19, -0.72], [0.19, -0.72]], e.team.shade, 0.012);
    if (e.ember) {
      // five flame spikes in place of the merlons
      paint(e, round([[-0.2, -0.8], [-0.17, -0.95], [-0.1, -0.84], [-0.05, -0.97], [0, -0.84], [0.05, -0.97], [0.1, -0.84], [0.17, -0.95], [0.2, -0.8]]), e.motif, 60);
    } else {
      // three leaf lobes
      [-0.12, 0, 0.12].forEach((x, i) => paint(e, { pts: ellipse(x, x === 0 ? -0.9 : -0.87, 0.055, 0.07, 8) }, e.motif, 60 + i));
    }
  },
};

const QUEEN: PieceSpec = {
  body: {
    pts: [[-0.25, -0.1], [0, -0.075], [0.25, -0.1], [0.2, -0.2], [0.11, -0.3], [0.09, -0.4], [0.14, -0.45], [0, -0.48], [-0.14, -0.45], [-0.09, -0.4], [-0.11, -0.3], [-0.2, -0.2]],
  },
  hips: 0.085,
  legTop: -0.11,
  hem: { hw: 0.22, top: -0.12 },
  shoulder: [0.12, -0.42],
  armLen: 0.2,
  head: { c: [0, -0.6], r: 0.15 },
  face: { eyeY: 0.1, mouthY: 0.52 },
  behind(e) {
    const side: Pt[] = [[-0.1, -0.72], [-0.2, -0.66], [-0.23, -0.52], [-0.19, -0.42], [-0.12, -0.46], [-0.12, -0.58]];
    paint(e, { pts: side }, hair, 20);
    paint(e, { pts: mirror(side) }, hair, 21);
  },
  bodyDecor(e) {
    stroke(e, [[-0.1, -0.31], [0.1, -0.31]], PALETTE.earth.hayGold, 0.03);
  },
  hat(e) {
    // forest: rounded leaf-tip points; ember: sharper points over deeper notches
    const [r, lift, dip] = e.ember ? [0.002, 0.03, 0.04] : [0.03, 0, 0];
    const crown: Pt[] = [[-0.15, -0.69], [-0.14, -0.85 - lift], [-0.1, -0.77 + dip], [-0.07, -0.87 - lift], [-0.035, -0.77 + dip], [0, -0.9 - lift], [0.035, -0.77 + dip], [0.07, -0.87 - lift], [0.1, -0.77 + dip], [0.14, -0.85 - lift], [0.15, -0.69], [0, -0.67]];
    paint(e, round(crown, r), gold, 30);
    const tip: Fill = { base: e.team.highlight, shade: e.team.shade };
    [[-0.14, -0.865], [-0.07, -0.885], [0, -0.915], [0.07, -0.885], [0.14, -0.865]].forEach(([x, y], i) => paint(e, ball(x, y - lift, 0.02), tip, 31 + i));
  },
};

const KING: PieceSpec = {
  body: {
    pts: [[-0.25, -0.1], [0, -0.08], [0.25, -0.1], [0.27, -0.22], [0.24, -0.38], [0.13, -0.47], [0, -0.49], [-0.13, -0.47], [-0.24, -0.38], [-0.27, -0.22]],
  },
  hips: 0.1,
  legTop: -0.12,
  hem: { hw: 0.25, top: -0.12 },
  shoulder: [0.25, -0.39],
  armLen: 0.22,
  head: { c: [0, -0.62], r: 0.17 },
  face: { eyeY: 0.1, mouthY: 0.52 },
  behind(e) {
    // small cape peeking out around the shoulders; the hem is scalloped for forest, zig-zag for ember
    const left: Pt[] = [[-0.16, -0.48], [-0.31, -0.42], [-0.36, -0.25], [-0.35, -0.09]];
    const hem: Pt[] = e.ember
      ? [[-0.3, -0.03], [-0.2, -0.085], [-0.1, -0.03], [0, -0.085], [0.1, -0.03], [0.2, -0.085], [0.3, -0.03]]
      : [[-0.28, -0.045], [-0.14, -0.02], [0, -0.045], [0.14, -0.02], [0.28, -0.045]];
    const cape: Pt[] = [...left, ...hem, ...mirror(left).reverse()];
    paint(e, e.ember ? round(cape, 0.004) : { pts: cape }, { base: e.team.shade, shade: PALETTE.ink, highlight: e.team.base }, 20);
  },
  bodyDecor(e) {
    // ermine collar
    paint(e, { pts: ellipse(0, -0.47, 0.17, 0.045, 10) }, { base: PALETTE.parchment, shade: PALETTE.skinShade }, 21);
    for (const x of [-0.09, 0, 0.09]) paint(e, ball(x, -0.455, 0.008), { base: PALETTE.ink, shade: PALETTE.ink }, 22);
  },
  hat(e) {
    paint(e, { round: 0.008, pts: [[-0.17, -0.72], [-0.175, -0.84], [-0.09, -0.775], [0, -0.86], [0.09, -0.775], [0.175, -0.84], [0.17, -0.72], [0, -0.7]] }, gold, 30);
    paint(e, ball(0, -0.77, 0.02), { base: e.team.highlight, shade: e.team.shade }, 31);
    // ember: small horns folded into the crown notches
    if (e.ember) [-0.09, 0.09].forEach((x, i) => paint(e, round([[x - 0.026, -0.775], [x, -0.875], [x + 0.026, -0.775]], 0.004), e.motif, 60 + i));
    // cross on top
    paint(e, { round: 0.004, pts: [[-0.025, -0.855], [0.025, -0.855], [0.025, -0.905], [0.07, -0.905], [0.07, -0.955], [0.025, -0.955], [0.025, -0.995], [-0.025, -0.995], [-0.025, -0.955], [-0.07, -0.955], [-0.07, -0.905], [-0.025, -0.905]] }, gold, 32);
  },
};

export const PIECE_SPECS: Record<Piece, PieceSpec> = {
  pawn: PAWN,
  knight: KNIGHT,
  bishop: BISHOP,
  rook: ROOK,
  queen: QUEEN,
  king: KING,
};

export const PIECE_SEED: Record<Piece, number> = { pawn: 1, knight: 2, bishop: 3, rook: 4, queen: 5, king: 6 };
