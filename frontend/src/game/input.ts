import { COVERS, resolveMove, type Rect } from "@chess-boxing/types/arena";
import { ARENA_HEIGHT, ARENA_WIDTH, PLAYER_RADIUS, type Vec2 } from "./arena";

export const MAX_SPEED = 300; // px/s, mirrors backend GunGameService
export const INPUT_HZ = 60;

export type Key = "w" | "a" | "s" | "d";
export type KeysPressed = Record<Key, boolean>;

export const NO_KEYS: KeysPressed = { w: false, a: false, s: false, d: false };

export function toKey(raw: string): Key | null {
  const k = raw.toLowerCase();
  return k === "w" || k === "a" || k === "s" || k === "d" ? k : null;
}

/** Unit direction from pressed keys (zero vector if none or cancelling). */
export function directionFromKeys(keys: KeysPressed): Vec2 {
  const x = (keys.d ? 1 : 0) - (keys.a ? 1 : 0);
  const y = (keys.s ? 1 : 0) - (keys.w ? 1 : 0);
  const len = Math.hypot(x, y);
  return len === 0 ? { x: 0, y: 0 } : { x: x / len, y: y / len };
}

/**
 * Advance a position by direction at speed (clamped to MAX_SPEED) over dtMs, inside the arena and around
 * `covers` (pass only the intact cover: broken cover no longer blocks).
 */
export function stepPosition(
  pos: Vec2,
  dir: Vec2,
  speed: number,
  dtMs: number,
  covers: readonly Rect[] = COVERS,
): Vec2 {
  const s = Math.min(MAX_SPEED, Math.max(0, speed));
  const d = (s * dtMs) / 1000;
  return resolveMove(pos, { x: pos.x + dir.x * d, y: pos.y + dir.y * d }, PLAYER_RADIUS, covers);
}

/** Normalized aim vector from a position to a target (zero if identical). */
export function aimVector(from: Vec2, target: Vec2): Vec2 {
  const dx = target.x - from.x;
  const dy = target.y - from.y;
  const len = Math.hypot(dx, dy);
  return len === 0 ? { x: 0, y: 0 } : { x: dx / len, y: dy / len };
}

/** Convert client (viewport) coordinates to arena coordinates for a canvas-sized element. */
export function clientToArena(clientX: number, clientY: number, rect: DOMRect): Vec2 {
  const sx = rect.width === 0 ? 1 : ARENA_WIDTH / rect.width;
  const sy = rect.height === 0 ? 1 : ARENA_HEIGHT / rect.height;
  return {
    x: Math.min(ARENA_WIDTH, Math.max(0, (clientX - rect.left) * sx)),
    y: Math.min(ARENA_HEIGHT, Math.max(0, (clientY - rect.top) * sy)),
  };
}
