import type { Piece } from "@chess-boxing/types/weapons";
import { PIECE_SPECS } from "../art/pieces";
import { muzzlePoint, naturalSize } from "../art/weapons/draw";
import type { Vec2 } from "./arena";

/** Weapon hold geometry in view space (art upright, y down), relative to the character's feet; pure so the muzzle is testable. */

/** The kit splays the arms this far from the aim (ARM_SPLAY in art/drawCharacter.ts); the hands meet at cos(splay) of the arm length. */
const HAND_SPLAY = 0.4;

/** Aiming away from the viewer (up the screen) puts the weapon behind the body (characters.md section 7). */
export const BEHIND_SIN = -0.3;

/** A sprite aimed left would be upside down, so it is mirrored across its own axis. */
export const isFlipped = (aim: number): boolean => Math.cos(aim) < 0;
export const isBehind = (aim: number): boolean => Math.sin(aim) < BEHIND_SIN;

/** Where the weapon grip sits: the aim pivot (0, shoulder height) plus the arm reach along `aim`. Rest geometry: ignores lean, squash and lift. */
export function gripOffset(piece: Piece, aim: number, size: number): Vec2 {
  const spec = PIECE_SPECS[piece];
  const reach = spec.armLen * size * Math.cos(HAND_SPLAY);
  return { x: reach * Math.cos(aim), y: spec.shoulder[1] * size + reach * Math.sin(aim) };
}

/** Where the muzzle is (flash, beam, tracer start): the grip plus the sprite's muzzle offset, mirrored when the sprite is flipped. */
export function muzzleOffset(piece: Piece, tier: number, aim: number, size: number): Vec2 {
  const grip = gripOffset(piece, aim, size);
  const [mx, my] = muzzlePoint(tier, naturalSize(tier), aim);
  if (!isFlipped(aim)) return { x: grip.x + mx, y: grip.y + my };
  // Reflect the offset across the aim axis: 2 (v . u) u - v.
  const ux = Math.cos(aim);
  const uy = Math.sin(aim);
  const dot = mx * ux + my * uy;
  return { x: grip.x + 2 * dot * ux - mx, y: grip.y + 2 * dot * uy - my };
}
