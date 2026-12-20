// Data-driven weapon art: sprite parts, projectile looks and juice rules. Index = tier - 1 = index into WEAPONS.
import { PALETTE } from "@chess-boxing/types/palette";

const { earth, blight, parchment } = PALETTE;

/** Material -> [base, shade]. `a` is the team accent (the only team-tinted material). */
export const MATERIALS = {
  w: [PALETTE.wood, PALETTE.woodShade],
  i: [blight.charredGray, blight.ashBlack],
  b: [earth.hayGold, earth.soilBrown],
  c: [blight.moltenOrange, blight.emberRed],
  m: [earth.moss, earth.deepForest],
  s: [parchment, blight.charredGray],
} as const;
export type Mat = keyof typeof MATERIALS | "a";

/** r = rect (x,y,w,h,radius), c = circle (x,y,r), p = polygon (x,y pairs), l = polyline stroke (n[0] = width). */
export interface Part {
  k: "r" | "c" | "p" | "l";
  n: number[];
  m: Mat;
}
export interface Sprite {
  /** Box size in px (16 px = PLAYER_RADIUS); the box origin is top-left and the weapon aims along +x. */
  w: number;
  h: number;
  grip: [number, number];
  muzzle: [number, number];
  parts: Part[];
}

const r = (x: number, y: number, w: number, h: number, m: Mat, rad = 1.5): Part => ({ k: "r", n: [x, y, w, h, rad], m });
const c = (x: number, y: number, rad: number, m: Mat): Part => ({ k: "c", n: [x, y, rad], m });
const p = (m: Mat, ...n: number[]): Part => ({ k: "p", n, m });
const l = (m: Mat, width: number, ...n: number[]): Part => ({ k: "l", n: [width, ...n], m });
const spr = (w: number, h: number, grip: [number, number], muzzle: [number, number], ...parts: Part[]): Sprite => ({ w, h, grip, muzzle, parts });

export const SPRITES: readonly Sprite[] = [
  // 1 Pistol: boxy slide, wooden grip
  spr(20, 14, [6, 10], [20, 3], r(3, 0, 17, 6, "i"), r(3, 5, 10, 3, "i"), r(3, 6, 6, 8, "w", 2), r(3, 10, 6, 2, "a", 0), r(18, 1, 2, 4, "b", 0.5)),
  // 2 Revolver: big brass cylinder, hammer, long barrel
  spr(24, 15, [6, 10], [24, 4], r(10, 2, 14, 4, "i", 1), r(4, 1, 10, 8, "i"), p("i", 2, 0, 6, 0, 5, 3), c(11, 5.5, 5, "b"), c(11, 5.5, 1.6, "i"), p("w", 3, 8, 9, 8, 8, 15, 2, 15), r(3, 12, 5, 1.6, "a", 0)),
  // 3 Boing Blaster: toy, green bulb body, spring barrel, brass bell
  spr(25, 16, [6, 11], [25, 6.5], r(1, 2, 13, 9, "m", 4), r(1, 5.5, 13, 2, "a", 0), r(4, 9, 6, 7, "w", 2), l("i", 1.6, 14, 6.5, 15, 3.5, 16, 9, 17, 3.5, 18, 9, 19, 6.5), p("b", 19, 5, 25, 1, 25, 12, 19, 8)),
  // 4 Boomerang Gun: wooden V body, iron muzzle
  spr(24, 16, [8, 11], [24, 7.5], p("w", 0, 3, 4, 0, 11, 8, 24, 5, 24, 10, 9, 15, 5, 13), r(15, 5.5, 9, 4.2, "i", 1), c(8, 11, 2.2, "b"), c(3, 3.5, 1.6, "a")),
  // 5 Submachine Gun: stubby box, long mag
  spr(24, 18, [7, 9], [24, 4.2], r(2, 1, 17, 7, "i"), r(19, 3, 5, 2.5, "i", 1), p("i", 8, 7, 13, 7, 12, 18, 7, 18), r(3, 7, 4, 8, "w", 1.5), r(2, 3, 17, 1.6, "a", 0), c(6, 1, 1.3, "b")),
  // 6 Pump Shotgun: stock, brass receiver, pump forend
  spr(36, 14, [10, 9], [36, 4.8], p("w", 0, 4, 12, 5, 12, 9, 3, 14, 0, 13), r(10, 3, 26, 3.6, "i", 1), r(14, 6.6, 20, 2.4, "i", 1), r(8, 2.5, 8, 6, "b", 1), r(18, 5, 12, 8.5, "w", 3.5), r(34, 2.5, 2, 4.6, "b", 0), r(1, 8, 3, 3, "a", 0)),
  // 7 Double-Barrel Shotgun: two stacked barrels, brass bands
  spr(34, 14, [9, 9], [34, 4.8], p("w", 0, 5, 11, 5, 11, 9, 3, 14, 0, 13), r(9, 1.5, 25, 3.3, "i", 1), r(9, 4.8, 25, 3.3, "i", 1), r(18, 1, 2.5, 8, "b", 0), r(28, 1, 2.5, 8, "b", 0), c(11, 7, 2.5, "b"), r(15, 8, 10, 3, "w", 1.5), r(1, 8, 3, 3, "a", 0)),
  // 8 Burst Rifle: three brass rings on the barrel
  spr(32, 16, [10, 10], [32, 4.7], r(5, 2, 17, 6, "i"), r(22, 3.2, 10, 3, "i", 1), r(24, 2.4, 1.8, 4.6, "b", 0), r(27, 2.4, 1.8, 4.6, "b", 0), r(30, 2.4, 1.8, 4.6, "b", 0), p("w", 0, 3, 6, 3, 6, 9, 2, 10, 0, 8), r(8, 8, 4, 7, "w", 1.5), p("i", 13, 8, 17, 8, 17, 14, 14, 15), r(8, 11, 4, 1.6, "a", 0)),
  // 9 Assault Rifle: carry handle, curved mag, wood furniture
  spr(36, 17, [12, 11], [36, 4.8], r(7, 2, 18, 6.5, "i"), r(24, 2.5, 8, 5.5, "w"), r(31, 3.6, 5, 2.5, "i", 1), p("w", 0, 3, 8, 3, 8, 9, 3, 11, 0, 9), r(10, 8.5, 4, 7.5, "w"), p("i", 16, 8.5, 21, 8.5, 22, 16, 17, 17), r(12, 0, 8, 2.4, "b", 1), r(0, 5, 3, 2, "a", 0)),
  // 10 Marksman Rifle: wooden receiver, brass scope
  spr(40, 16, [12, 11], [40, 7.3], r(13, 0, 12, 3.4, "b", 1.6), r(17, 0, 2, 3.4, "a", 0), r(15, 3.2, 2, 2.4, "i", 0), r(21, 3.2, 2, 2.4, "i", 0), r(8, 5, 14, 5, "w"), r(21, 6, 19, 2.6, "i", 1), r(22, 5.5, 10, 4, "w"), p("w", 0, 6, 9, 6, 9, 11, 2, 14, 0, 12), r(10, 10, 4, 6, "w"), r(15, 10, 3.5, 4, "i", 1)),
  // 11 Light Machine Gun: drum mag, heavy barrel, bipod
  spr(40, 20, [14, 10], [40, 6.1], l("i", 1.4, 34, 9, 33, 19), l("i", 1.4, 36, 9, 38, 19), r(8, 3, 20, 7, "i"), r(27, 4, 13, 4.2, "i", 1), r(30, 3.4, 6, 5.4, "b"), c(19, 14, 5.5, "b"), c(19, 14, 2, "i"), p("w", 0, 4, 9, 4, 9, 10, 2, 12, 0, 10), r(9, 9, 4, 6, "w"), r(8, 5.5, 20, 1.6, "a", 0)),
  // 12 Sniper Rifle: huge scope, long barrel, muzzle brake
  spr(44, 17, [13, 11], [44, 8], r(8, 6, 16, 4.5, "i"), r(23, 6.8, 17, 2.4, "i", 1), r(39, 5.8, 5, 4.4, "b", 1), r(12, 0, 18, 5, "i", 2.5), r(16, 0, 2, 5, "a", 0), c(30, 2.5, 3, "c"), r(13, 4.5, 2, 2, "i", 0), r(25, 4.5, 2, 2, "i", 0), p("w", 0, 7, 9, 7, 9, 12, 3, 15, 0, 13), r(10, 10, 4, 6, "w")),
  // 13 Laser Gun: brass ray-gun, crystal barrel and orb, coils
  spr(28, 20, [8, 13], [28, 8], p("b", 2, 5, 14, 3, 18, 8, 14, 12, 4, 12), r(16, 6, 12, 4, "c", 2), r(18, 4.5, 2, 7, "b", 0), r(22, 4.5, 2, 7, "b", 0), c(9, 3.5, 3.5, "c"), r(4, 11, 5, 9, "w", 2), r(4, 15, 5, 1.8, "a", 0)),
  // 14 Grenade Launcher: fat tube, brass drum, bell
  spr(34, 20, [12, 14], [34, 7], r(0, 5, 5, 5, "w", 2), r(4, 3, 28, 8, "i", 3), r(30, 1, 4, 12, "b", 1.5), c(14, 8, 7, "b"), c(14, 8, 2.5, "i"), r(11, 13, 5, 7, "w", 2), r(22, 11, 3, 5, "w", 1), r(5, 3.6, 2.4, 6.8, "a", 0)),
  // 15 Bazooka: absurdly big tube with a brass crown, shell peeking out
  spr(44, 25, [20, 19], [44, 12], r(2, 6, 36, 12, "i", 5), p("b", 14, 6, 15, 1, 18, 4, 21, 0, 24, 4, 27, 1, 28, 6), r(0, 5, 4, 14, "b", 2), r(36, 4, 6, 16, "b", 2), p("c", 42, 8, 44, 12, 42, 16), r(26, 6, 5, 12, "a", 0), r(6, 18, 12, 4, "w", 2), r(18, 17, 4, 8, "w", 2)),
  // 16 Knife: dagger with brass guard
  spr(14, 10, [2.5, 5], [14, 5], r(0, 3, 5, 4, "w", 1.5), r(1, 3, 2, 4, "a", 0), r(4.5, 0.5, 2, 9, "b", 1), p("s", 6.5, 2.5, 11, 2.5, 14, 5, 11, 7.5, 6.5, 7.5)),
];

export type ProjShape = "bullet" | "pellet" | "spring" | "boom" | "ball" | "shell" | "beam" | "arc";
export interface Proj {
  shape: ProjShape;
  /** Core diameter in px (art bible: 5 to 16). */
  core: number;
  color: string;
  /** Trail duration in seconds; default TRAIL_S, so trail length is proportional to projectileSpeed. */
  trailS?: number;
  splat?: "puff" | "zap" | "slash";
}
const { hayGold } = earth;
const { moltenOrange, emberRed } = blight;
export const PROJ: readonly Proj[] = [
  { shape: "bullet", core: 5, color: hayGold },
  { shape: "bullet", core: 6, color: parchment },
  { shape: "spring", core: 7, color: moltenOrange, trailS: 0.08 },
  { shape: "boom", core: 8, color: hayGold, trailS: 0.3 },
  { shape: "bullet", core: 5, color: parchment },
  { shape: "pellet", core: 5, color: hayGold },
  { shape: "pellet", core: 5, color: hayGold },
  { shape: "bullet", core: 6, color: moltenOrange },
  { shape: "bullet", core: 6, color: parchment },
  { shape: "bullet", core: 7, color: hayGold },
  { shape: "bullet", core: 6, color: hayGold },
  { shape: "bullet", core: 8, color: parchment },
  { shape: "beam", core: 5, color: moltenOrange, splat: "zap" },
  { shape: "ball", core: 12, color: hayGold, trailS: 0.05, splat: "puff" },
  { shape: "shell", core: 16, color: emberRed, trailS: 0.08, splat: "puff" },
  { shape: "arc", core: 7, color: parchment, splat: "slash" },
];
export const TRAIL_S = 0.02;
export const FRAME_MS = 16;
export const BEAM_MS = 90;
export const SWIPE_MS = 140;

/** Damage -> juice, from art bible section 10. Infinity (knife) lands in the top row. */
export function juice(damage: number) {
  const [frames, shake, shakeMs, number, squash] =
    damage <= 15 ? [1, 0, 0, 16, 0.85] : damage <= 25 ? [2, 2, 80, 20, 0.75] : damage <= 40 ? [3, 4, 120, 24, 0.7] : [4, 6, 180, 30, 0.65];
  return { frames, shake, shakeMs, number, squash };
}
