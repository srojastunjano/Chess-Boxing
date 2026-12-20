import type { Phase } from "../../../../types/index";

/**
 * Phase transition banner timing and round counting (docs/art/ui.md section 6). Pure and DOM-free so it can be unit tested.
 * The overlay is visual only (DESIGN decision U6): it never blocks input and gameplay timing does not depend on it.
 */

export type BannerStage = "pop" | "hold" | "out" | "done";

/** Stage lengths in ms. pop = 150 ms anticipation + 200 ms overshoot + 120 ms settle; out = 250 ms exit + quiet tail. */
export interface BannerTimings {
  pop: number;
  hold: number;
  out: number;
}

export const BANNER_TIMINGS: BannerTimings = { pop: 470, hold: 630, out: 400 };
/** Reduced motion: fade in 150 ms, hold 1000 ms, fade out 150 ms; no scale, wobble or wipe. */
export const REDUCED_BANNER_TIMINGS: BannerTimings = { pop: 150, hold: 1000, out: 150 };

const timingsFor = (reduced: boolean): BannerTimings => (reduced ? REDUCED_BANNER_TIMINGS : BANNER_TIMINGS);

export function bannerDurationMs(reduced: boolean): number {
  const t = timingsFor(reduced);
  return t.pop + t.hold + t.out;
}

/** Stage boundaries after the first one: the stage that starts at `atMs` after the transition began. */
export function bannerSchedule(reduced: boolean): { stage: BannerStage; atMs: number }[] {
  const t = timingsFor(reduced);
  return [
    { stage: "hold", atMs: t.pop },
    { stage: "out", atMs: t.pop + t.hold },
    { stage: "done", atMs: t.pop + t.hold + t.out },
  ];
}

export function bannerStage(elapsedMs: number, reduced: boolean): BannerStage {
  let stage: BannerStage = "pop";
  for (const s of bannerSchedule(reduced)) if (elapsedMs >= s.atMs) stage = s.stage;
  return stage;
}

/** Direction the wipe band travels: chess to gun sweeps bottom-left to top-right, gun to chess back. No wipe otherwise. */
export type WipeDirection = "up-right" | "down-left";

export function wipeDirection(from: Phase | null, to: Phase): WipeDirection | null {
  if (from === "chess" && to === "gun") return "up-right";
  if (from === "gun" && to === "chess") return "down-left";
  return null;
}

/** Tracks which transition the banner is showing. `key` changes on every phase change so a running banner restarts. */
export interface RoundTrack {
  phase: Phase;
  /** Previous phase, or null for the first banner of the match. */
  from: Phase | null;
  /** Gun phases started so far. */
  guns: number;
  key: number;
}

export function startTrack(phase: Phase): RoundTrack {
  return { phase, from: null, guns: phase === "gun" ? 1 : 0, key: 1 };
}

/** Returns the same object when the phase did not change. */
export function advanceTrack(track: RoundTrack, phase: Phase): RoundTrack {
  if (phase === track.phase) return track;
  return { phase, from: track.phase, guns: track.guns + (phase === "gun" ? 1 : 0), key: track.key + 1 };
}

/** Round shown for the track's phase: gun phase N is round N; the chess phase after it opens round N + 1. */
export function trackRound(track: RoundTrack): number {
  return track.phase === "gun" ? track.guns : track.guns + 1;
}

export function bannerText(phase: Phase, round: number): string {
  return `ROUND ${round} — ${phase === "gun" ? "GUN" : "CHESS"}!`;
}
