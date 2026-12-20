import { ARENA_HEIGHT, ARENA_WIDTH, type Rect, type Vec2 } from "./arena";

/**
 * Each client rotates its rendered view 180 degrees so its own base is bottom-left (DESIGN.md 8). Rendering only:
 * server and prediction coordinates ("world") never change. p1 already has its base bottom-left, so only p2 is rotated.
 */
export type Side = "p1" | "p2";

const rotated = (side: Side): boolean => side === "p2";

/** World (server) point to the point where it is drawn on screen. */
export function worldToView(p: Vec2, side: Side): Vec2 {
  return rotated(side) ? { x: ARENA_WIDTH - p.x, y: ARENA_HEIGHT - p.y } : { x: p.x, y: p.y };
}

/** Screen point back to world; a 180-degree rotation is its own inverse. */
export const viewToWorld = worldToView;

/** Screen-space direction (W = up) to the world direction that moves the player that way. `0 -` avoids negative zero. */
export function viewDirToWorld(d: Vec2, side: Side): Vec2 {
  return rotated(side) ? { x: 0 - d.x, y: 0 - d.y } : { x: d.x, y: d.y };
}

/** World rect to the screen rect it occupies (same size, mirrored position). */
export function worldRectToView(r: Rect, side: Side): Rect {
  if (!rotated(side)) return { ...r };
  return { x: ARENA_WIDTH - r.x - r.w, y: ARENA_HEIGHT - r.y - r.h, w: r.w, h: r.h };
}
