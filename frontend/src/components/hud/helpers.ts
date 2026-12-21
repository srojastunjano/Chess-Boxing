/** Pure HUD rules (docs/art/ui.md sections 2, 4 and weapons.md section 6). No React, no DOM. */

/** Viewport width where the HUD is drawn at its design size (u = 1). */
const U_BASE_WIDTH = 1366;
/** Viewport width where the HUD reaches its largest scale. */
const U_MAX_WIDTH = 1920;
const U_MAX = 1.25;

/** UI unit `u`: 1 at 1366 wide, 1.25 at 1920 wide, linear in between and clamped outside. */
export function uScale(viewportWidth: number): number {
  const t = (viewportWidth - U_BASE_WIDTH) / (U_MAX_WIDTH - U_BASE_WIDTH);
  return 1 + (U_MAX - 1) * Math.min(1, Math.max(0, t));
}

export type HpBand = "ok" | "mid" | "low";

/** More than 50: ok. 26 to 50: mid. 25 or less: low. Bands use the displayed (rounded up) HP. */
export function hpBand(hp: number): HpBand {
  const shown = Math.ceil(hp);
  if (shown <= 25) return "low";
  if (shown <= 50) return "mid";
  return "ok";
}

/** Magazines up to this many rounds are drawn as one pip per round; larger ones as a number. */
export const MAX_PIPS = 12;

/** Number of pips for a magazine, or null when the readout is a number (13 and up) or infinite (knife). */
export function pipCount(magazine: number): number | null {
  return Number.isFinite(magazine) && magazine <= MAX_PIPS ? magazine : null;
}

/** Fraction of the magazine at or below which the ammo readout warns. */
export const LOW_AMMO_FRACTION = 0.25;

/**
 * Low ammo: not empty and at or below 25% of the magazine, rounded up (Pistol 3 of 12).
 * A one-round magazine is never "low": it is either ready or empty.
 */
export function isLowAmmo(ammo: number, magazine: number): boolean {
  if (!Number.isFinite(ammo) || !Number.isFinite(magazine) || magazine <= 1) return false;
  return ammo > 0 && ammo <= Math.ceil(magazine * LOW_AMMO_FRACTION);
}

export type ClockState = "running" | "paused" | "low" | "flagged";

/** Time below which a running clock switches to the low-time chip. */
export const LOW_TIME_MS = 10_000;

export function clockState(ms: number, active: boolean): ClockState {
  if (ms <= 0) return "flagged";
  if (active) return ms < LOW_TIME_MS ? "low" : "running";
  return "paused";
}

/** "m:ss", rounded up so the clock never shows 0:00 before time is up. */
export function formatMmSs(ms: number): string {
  const t = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
}

/** "0:07.4": tenths shown under 10 s (rounded up, same rule as formatMmSs). */
export function formatLowTime(ms: number): string {
  const tenths = Math.max(0, Math.ceil(ms / 100));
  return `${Math.floor(tenths / 600)}:${String(Math.floor(tenths / 10) % 60).padStart(2, "0")}.${tenths % 10}`;
}

/** The phase round timer takes the low-time look for its last 10 seconds. */
export function roundTimerLow(ms: number): boolean {
  return ms > 0 && ms <= LOW_TIME_MS;
}

export type LadderCell = "reached" | "current" | "pending";

/** What a player's tick under ladder slot `slot` shows, given that player's tier. */
export function ladderCell(playerTier: number, slot: number): LadderCell {
  if (playerTier === slot) return "current";
  return playerTier > slot ? "reached" : "pending";
}
