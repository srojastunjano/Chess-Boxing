// Pure animation timeline for board pieces (timings from docs/art/ui.md section 5); no DOM, no clock: callers pass elapsed ms.
import { hopPose, idlePose, restPose, withExpression, type Pose } from "../../art/pose";

/** A move hop: anticipation, flight, landing (`hopPose`). */
export const HOP_MS = 700;
/** The capturer lands (end of the landing squash) and the victim is hit. */
export const CAPTURE_HIT_MS = Math.round(0.78 * HOP_MS);
export const VICTORY_MS = 450;
const FLATTEN_MS = 200;
const PUFF_MS = 300;
/** Ghost timeline: stand until hit, flatten, then dust puffs while it fades. */
export const GHOST_MS = CAPTURE_HIT_MS + FLATTEN_MS + PUFF_MS;
export const SHAKE_MS = 270;
const SHAKE_PERIOD_MS = 90;
const SHAKE_PX = 2;
const SELECT_LIFT = 0.06;
const PUFFS = 8;
/** Share of the hop (progress) spent in the air; the piece travels only then. */
const AIR_FROM = 0.22;
const AIR_TO = 0.72;

const clamp01 = (x: number): number => Math.min(1, Math.max(0, x));
const smooth = (x: number): number => x * x * (3 - 2 * x);

/** A small celebratory hop: half the lift and 60% of the squash of a move hop, with a grin. */
export function victoryPose(progress: number): Pose {
  const h = hopPose(progress);
  return {
    ...withExpression(h, "grin"),
    lift: h.lift * 0.5,
    squashX: 1 + (h.squashX - 1) * 0.6,
    squashY: 1 + (h.squashY - 1) * 0.6,
  };
}

export interface SpriteState {
  /** The piece just arrived from this offset, in squares (origin square minus destination square). */
  hop?: { dx: number; dy: number };
  /** The piece just captured: victory hop after landing. */
  victor: boolean;
  checked: boolean;
  lifted: boolean;
  /** Breathing idle (side to move only). */
  idle: boolean;
  /** Shake and move the piece at all; false under reduced motion. */
  motion: boolean;
  seed: number;
}

export interface SpriteFrame {
  pose: Pose;
  /** Offset from the piece's square, in squares. */
  ox: number;
  oy: number;
  /** Horizontal shake in px. */
  shake: number;
  /** A one-shot animation is still running, so the caller must keep drawing. */
  busy: boolean;
}

/**
 * `t` ms since the piece mounted, `checkT` ms since it became checked (null when it is not),
 * `clock` a free-running time for the idle breathing.
 */
export function spriteFrame(s: SpriteState, t: number, checkT: number | null, clock: number): SpriteFrame {
  let pose: Pose;
  let ox = 0;
  let oy = 0;
  let busy = false;
  if (s.motion && s.hop && t < HOP_MS) {
    const p = t / HOP_MS;
    pose = hopPose(p);
    const rest = 1 - smooth(clamp01((p - AIR_FROM) / (AIR_TO - AIR_FROM)));
    ox = s.hop.dx * rest;
    oy = s.hop.dy * rest;
    busy = true;
  } else if (s.motion && s.victor && s.hop && t >= HOP_MS && t < HOP_MS + VICTORY_MS) {
    pose = victoryPose((t - HOP_MS) / VICTORY_MS);
    busy = true;
  } else {
    pose = s.idle ? idlePose(clock, s.seed) : restPose();
  }
  if (s.checked) pose = withExpression(pose, "sweat");
  if (s.lifted) pose = { ...pose, lift: pose.lift + SELECT_LIFT };
  let shake = 0;
  if (s.motion && s.checked && checkT !== null && checkT < SHAKE_MS) {
    shake = SHAKE_PX * Math.sin((checkT / SHAKE_PERIOD_MS) * Math.PI * 2);
    busy = true;
  }
  return { pose, ox, oy, shake, busy };
}

/** A dust puff, in units of the character size from the ground point. */
export interface Puff {
  x: number;
  y: number;
  r: number;
  alpha: number;
}

export interface GhostFrame {
  pose: Pose;
  /** Opacity of the flattened victim. */
  alpha: number;
  puffs: Puff[];
  done: boolean;
}

/** The captured piece: waits for the capturer to land, flattens, then fades in a ring of dust puffs. */
export function ghostFrame(t: number): GhostFrame {
  const f = clamp01((t - CAPTURE_HIT_MS) / FLATTEN_MS);
  const pose: Pose = { ...restPose(), squashY: 1 - 0.8 * smooth(f), squashX: 1 + 0.5 * smooth(f) };
  const p = clamp01((t - CAPTURE_HIT_MS - FLATTEN_MS) / PUFF_MS);
  const puffs: Puff[] =
    p > 0 && p < 1
      ? Array.from({ length: PUFFS }, (_, i) => {
          const a = (i / PUFFS) * Math.PI * 2 + 0.3;
          const d = 0.12 + 0.26 * p;
          return { x: Math.cos(a) * d, y: -0.06 + Math.sin(a) * d * 0.45, r: 0.05 + 0.05 * p, alpha: 0.6 * (1 - p) };
        })
      : [];
  return { pose, alpha: 1 - p, puffs, done: t >= GHOST_MS };
}
