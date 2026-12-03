import { coverHitDistance, resolveMove } from "@chess-boxing/types/arena";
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

/** Advance a position by direction at speed (clamped to MAX_SPEED) over dtMs, inside the arena and around cover. */
export function stepPosition(pos: Vec2, dir: Vec2, speed: number, dtMs: number): Vec2 {
  const s = Math.min(MAX_SPEED, Math.max(0, speed));
  const d = (s * dtMs) / 1000;
  return resolveMove(pos, { x: pos.x + dir.x * d, y: pos.y + dir.y * d }, PLAYER_RADIUS);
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

/** Prediction error (px) above which the local position snaps to the server's. */
export const SNAP_DISTANCE = 24;
const CORRECTION_RATE = 0.1; // fraction of a small error corrected per frame

/** Snap to the server position on large error, otherwise nudge towards it. */
export function reconcilePosition(predicted: Vec2, server: Vec2): Vec2 {
  const dx = server.x - predicted.x;
  const dy = server.y - predicted.y;
  if (Math.hypot(dx, dy) > SNAP_DISTANCE) return { ...server };
  return { x: predicted.x + dx * CORRECTION_RATE, y: predicted.y + dy * CORRECTION_RATE };
}

/** End point of a shot from `from` along unit `aim`: first cover hit or the arena edge. */
export function tracerEnd(from: Vec2, aim: Vec2): Vec2 {
  const edgeX = aim.x === 0 ? Infinity : ((aim.x > 0 ? ARENA_WIDTH : 0) - from.x) / aim.x;
  const edgeY = aim.y === 0 ? Infinity : ((aim.y > 0 ? ARENA_HEIGHT : 0) - from.y) / aim.y;
  const t = Math.min(edgeX, edgeY, coverHitDistance(from, aim));
  return { x: from.x + aim.x * t, y: from.y + aim.y * t };
}
