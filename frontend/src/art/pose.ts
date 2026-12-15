// Pure pose and expression logic for the procedural characters; no DOM, no randomness.

export type Expression = "neutral" | "wince" | "grin" | "sweat" | "fumble";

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
}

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
