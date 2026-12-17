import { BLIGHT_DPS, BLIGHT_MIN_RADIUS } from "@chess-boxing/types/arena";
import { ARENA_CENTER, type Vec2 } from "./arena";

/** The blight overlay is repainted only when its radius has moved at least this far (px). */
const BLIGHT_REDRAW_PX = 1;

/** Same rule as the server: a position is in the blight when it is farther than `radius` from the arena centre. */
export function isInBlight(pos: Vec2, radius: number | null): boolean {
  return radius !== null && Math.hypot(pos.x - ARENA_CENTER.x, pos.y - ARENA_CENTER.y) > radius;
}

/** Whether the overlay drawn for radius `drawn` is stale for `next` (null means no blight). */
export function needsBlightRedraw(drawn: number | null, next: number | null): boolean {
  if (drawn === null || next === null) return drawn !== next;
  return Math.abs(next - drawn) >= BLIGHT_REDRAW_PX;
}

/** HUD texts: the blight status while it exists, and a warning while the (living) local player stands in it. */
export function blightHud(
  radius: number | null,
  pos: Vec2,
  alive: boolean,
): { status: string | null; warning: string | null } {
  if (radius === null) return { status: null, warning: null };
  return {
    status: radius <= BLIGHT_MIN_RADIUS ? "Blight closed" : "Blight closing",
    warning: alive && isInBlight(pos, radius) ? `In the blight! −${BLIGHT_DPS} HP/s` : null,
  };
}
