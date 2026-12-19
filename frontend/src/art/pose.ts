// Pure pose and expression logic for the procedural characters; no DOM, no randomness.

export type Expression = "neutral" | "wince" | "grin" | "sweat" | "fumble" | "ko" | "dizzy";

export interface Pose {
  /** 1 = rest; horizontal scale. */
  squashX: number;
  /** 1 = rest; vertical scale. */
  squashY: number;
  /** Fraction of `size` the body is raised off the ground (hops). */
  lift: number;
  /** Body tilt in radians. */
  lean: number;
  /** Direction the arms reach in radians (0 = right, PI/2 = down/toward viewer). */
  aim: number;
  expression: Expression;
  blink: boolean;
  /** 1 (default) or -1: mirrors the asymmetric parts (the knight's muzzle and mane); aim is unaffected. */
  facing?: 1 | -1;
  /** Fraction of `size` the body is shifted on screen (kick-back, lunge); the shadow follows. Default 0. */
  offsetX?: number;
  offsetY?: number;
  /** 0..1 opacity of the character (death fade, spawn pop-in). Default 1. */
  alpha?: number;
  /** Spiral angle of the `dizzy` eyes in radians; see `dizzyPhase`. Default 0. */
  dizzyPhase?: number;
}

/** Loop and one-shot lengths in ms (docs/art/characters.md section 6); the kit has no clock, callers feed progress or time. */
export const POSE_MS = {
  idle: 3200,
  hop: 700,
  hit: 600,
  run: 560,
  recoil: 90,
  /** Minimum; longer weapon reloads stretch the progress. */
  reload: 400,
  death: 600,
  spawn: 500,
  tierUp: 700,
  lunge: 260,
} as const;

/** One turn of the dizzy spiral takes this long. */
export const DIZZY_TURN_MS = 600;

type Keyframe = [t: number, value: number];

const clamp01 = (x: number): number => Math.min(1, Math.max(0, x));
const smooth = (x: number): number => x * x * (3 - 2 * x);

/** Smoothstep interpolation between sorted [t, value] keyframes. */
function sample(keys: Keyframe[], t: number): number {
  for (let i = 1; i < keys.length; i++) {
    const [t1, v1] = keys[i];
    if (t <= t1) {
      const [t0, v0] = keys[i - 1];
      return v0 + (v1 - v0) * smooth((t - t0) / (t1 - t0));
    }
  }
  return keys[keys.length - 1][1];
}

/** Volume-preserving squash: height scale `sy`, width scale 1 / sy. */
function volumePose(sy: number): Pick<Pose, "squashX" | "squashY"> {
  return { squashX: 1 / sy, squashY: sy };
}

export function restPose(): Pose {
  return { squashX: 1, squashY: 1, lift: 0, lean: 0, aim: Math.PI / 2, expression: "neutral", blink: false };
}

const HOP_HEIGHT = 0.2;
const HOP_SQUASH: Keyframe[] = [
  [0, 1],
  [0.18, 0.78], // anticipation
  [0.3, 1.15], // launch stretch
  [0.5, 1.12],
  [0.68, 1.08],
  [0.78, 0.82], // landing squash
  [0.9, 1.04],
  [1, 1],
];

/** 0..1: anticipation squash, stretch in the air, landing squash, rest at 1. */
export function hopPose(progress: number): Pose {
  const p = clamp01(progress);
  const air = (p - 0.22) / 0.5;
  const lift = air > 0 && air < 1 ? HOP_HEIGHT * Math.sin(Math.PI * air) : 0;
  return { ...restPose(), ...volumePose(sample(HOP_SQUASH, p)), lift };
}

const HIT_SQUASH: Keyframe[] = [
  [0, 1],
  [0.1, 0.7], // sharp squish
  [0.3, 1.08],
  [0.55, 0.97],
  [1, 1],
];

/** 0..1: sharp squish and wince, recovers to rest at 1. */
export function hitPose(progress: number): Pose {
  const p = clamp01(progress);
  return {
    ...restPose(),
    ...volumePose(sample(HIT_SQUASH, p)),
    lean: -0.2 * Math.sin(Math.PI * p) * (1 - p) + 0, // + 0 normalizes -0
    expression: p < 0.9 ? "wince" : "neutral",
  };
}

/** Subtle breathing squash and a periodic blink; `seed` desyncs characters from each other. */
export function idlePose(timeMs: number, seed = 0): Pose {
  const phase = (timeMs / 3200) * Math.PI * 2 + seed * 1.7;
  const breathe = Math.sin(phase);
  const period = 3400 + ((Math.abs(Math.round(seed * 7919)) % 13) * 150);
  const t = (((timeMs + seed * 977) % period) + period) % period;
  return {
    ...restPose(),
    squashX: 1 - 0.02 * breathe,
    squashY: 1 + 0.03 * breathe,
    lean: 0.02 * Math.sin(phase * 0.5 + seed),
    blink: t < 130,
  };
}

export function withExpression(p: Pose, e: Expression): Pose {
  return { ...p, expression: e };
}

/** Spiral angle for the `dizzy` expression, `timeMs` after it started. */
export const dizzyPhase = (timeMs: number): number => (timeMs / DIZZY_TURN_MS) * Math.PI * 2;

/** A smooth bump 0 -> 1 -> 0 over [from, to] of progress, 0 outside. */
const bump = (p: number, from: number, to: number): number =>
  p > from && p < to ? Math.sin((Math.PI * (p - from)) / (to - from)) : 0;

const RUN_STEP_MS = POSE_MS.run / 2;

/**
 * Looping run cycle, two steps per `POSE_MS.run`: squashed at each contact, stretched mid-stride, bobbing up between.
 * `vx` is the screen-space velocity as a fraction of max speed (-1..1); the body leans toward it. Aim stays the caller's.
 */
export function runPose(timeMs: number, vx = 0, seed = 0): Pose {
  const u = ((((timeMs + seed * 137) / RUN_STEP_MS) % 1) + 1) % 1;
  const sy = 0.995 - 0.045 * Math.cos(Math.PI * 2 * u); // 0.95 at contact, 1.04 mid-stride
  return {
    ...restPose(),
    ...volumePose(sy),
    lift: 0.03 * Math.sin(Math.PI * u),
    lean: 0.12 * Math.min(1, Math.max(-1, vx)) + 0,
  };
}

const RECOIL_KICK = 0.04;

/** 0..1 over `POSE_MS.recoil`: kicks back along `aim` (radians) then eases home; `strength` (0..1+) scales it by weapon damage. */
export function recoilPose(progress: number, strength = 1, aim = Math.PI / 2): Pose {
  const p = clamp01(progress);
  const k = p < 0.2 ? smooth(p / 0.2) : 1 - smooth((p - 0.2) / 0.8);
  return {
    ...restPose(),
    ...volumePose(1 - 0.04 * k * strength),
    aim,
    offsetX: -Math.cos(aim) * RECOIL_KICK * k * strength + 0,
    offsetY: -Math.sin(aim) * RECOIL_KICK * k * strength + 0,
  };
}

const RELOAD_SQUASH: Keyframe[] = [
  [0, 1],
  [0.2, 0.94], // anticipation (80 ms of the 400 ms minimum)
  [0.45, 1.02],
  [0.6, 1.04], // top of the little hop
  [0.75, 0.97],
  [1, 1], // settle
];

/** 0..1 over the reload time (at least `POSE_MS.reload`): crouch, fumble face, a small hop at 60%, settle. Arms hang down. */
export function reloadPose(progress: number): Pose {
  const p = clamp01(progress);
  return {
    ...restPose(),
    ...volumePose(sample(RELOAD_SQUASH, p)),
    lift: 0.04 * bump(p, 0.45, 0.75),
    expression: p < 1 ? "fumble" : "neutral",
  };
}

const DEATH_SY: Keyframe[] = [[0, 1], [0.15, 1.2], [0.55, 0.15], [1, 0.15]];
const DEATH_SX: Keyframe[] = [[0, 1], [0.15, 1 / 1.2], [0.55, 1.6], [1, 1.6]];

/** 0..1 over `POSE_MS.death`: stretch with KO eyes, flatten and widen (not volume preserving: a squashed cartoon pancake), fade. */
export function deathPose(progress: number): Pose {
  const p = clamp01(progress);
  return {
    ...restPose(),
    squashX: sample(DEATH_SX, p),
    squashY: sample(DEATH_SY, p),
    expression: "ko",
    alpha: p < 0.55 ? 1 : 1 - smooth((p - 0.55) / 0.45),
  };
}

const SPAWN_SY: Keyframe[] = [[0, 0.1], [0.4, 1.2], [0.7, 0.96], [1, 1]];
const SPAWN_SX: Keyframe[] = [[0, 1.4], [0.4, 1 / 1.2], [0.7, 1 / 0.96], [1, 1]];

/**
 * 0..1 over `POSE_MS.spawn`: pops in from a flat disc with overshoot. Dizzy until the end; the face stays dizzy for
 * `DIZZY_TURN_MS` in total, so callers hold `withExpression(pose, "dizzy")` with `dizzyPhase` for the remaining 100 ms.
 */
export function spawnPose(progress: number): Pose {
  const p = clamp01(progress);
  return {
    ...restPose(),
    squashX: sample(SPAWN_SX, p),
    squashY: sample(SPAWN_SY, p),
    expression: p < 1 ? "dizzy" : "neutral",
    dizzyPhase: dizzyPhase(p * POSE_MS.spawn),
    alpha: clamp01(p / 0.2),
  };
}

const TIER_UP_SQUASH: Keyframe[] = [
  [0, 1],
  [0.2, 0.8], // crouch
  [0.4, 1.2], // jump stretch
  [0.55, 1.12],
  [0.75, 0.85], // landing
  [0.9, 1.03],
  [1, 1],
];

/** 0..1 over `POSE_MS.tierUp`: crouch, jump (the caller swaps the piece at 0.4, behind a star burst), land, grin. */
export function tierUpPose(progress: number): Pose {
  const p = clamp01(progress);
  return {
    ...restPose(),
    ...volumePose(sample(TIER_UP_SQUASH, p)),
    lift: 0.15 * bump(p, 0.2, 0.7),
    expression: p > 0.4 && p < 1 ? "grin" : "neutral",
  };
}

const LUNGE_SY: Keyframe[] = [[0, 1], [0.25, 0.92], [0.5, 1 / 1.15], [1, 1]];
const LUNGE_LEAN: Keyframe[] = [[0, 0], [0.25, -0.15], [0.5, 0.1], [1, 0]];
const LUNGE_DISTANCE: Keyframe[] = [[0, 0], [0.25, 0], [0.5, 0.3], [1, 0]];

/** 0..1 over `POSE_MS.lunge`: wind-up away from `dir` (radians), lunge 0.3 * size along it with sx 1.15, recover. */
export function lungePose(progress: number, dir = 0): Pose {
  const p = clamp01(progress);
  const d = sample(LUNGE_DISTANCE, p);
  const side = Math.cos(dir) < 0 ? -1 : 1;
  return {
    ...restPose(),
    ...volumePose(sample(LUNGE_SY, p)),
    lean: side * sample(LUNGE_LEAN, p) + 0,
    aim: dir,
    offsetX: Math.cos(dir) * d + 0,
    offsetY: Math.sin(dir) * d + 0,
  };
}

/** The loser's loop: slumped (sy 0.88, leaning 0.15) and breathing at half the idle amplitude. `expression` is sweat or ko. */
export function slumpPose(timeMs: number, seed = 0, expression: Expression = "sweat"): Pose {
  const idle = idlePose(timeMs, seed);
  const sy = 0.88 * (1 + (idle.squashY - 1) / 2);
  return {
    ...restPose(),
    ...volumePose(sy),
    lean: 0.15 + idle.lean / 2,
    expression,
    blink: idle.blink,
  };
}
