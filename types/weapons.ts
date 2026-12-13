// Shared gun-game weapon table; used by the server (authoritative) and the client (rendering, HUD).

export type Piece = "pawn" | "knight" | "bishop" | "rook" | "queen" | "king";

export type WeaponKind = "projectile" | "hitscan" | "melee";

export interface Weapon {
  name: string;
  piece: Piece;
  kind: WeaponKind;
  /** Damage per hit (per pellet) on a 100 HP base; Infinity = instant kill. */
  damage: number;
  /** Minimum ms between shots. */
  fireIntervalMs: number;
  /** Rounds per magazine; Infinity for the knife. */
  magazine: number;
  reloadMs: number;
  /** px/s, projectile weapons only. */
  projectileSpeed?: number;
  /** Max travel distance (projectile) or reach (melee), px. */
  range: number;
  /** Projectiles per shot (default 1). */
  pellets?: number;
  /** Total spread angle across pellets, radians. */
  spreadRad?: number;
  /** Wall bounces before the projectile dies. */
  bounces?: number;
  /** Constant turn rate in radians per second (boomerang). */
  curveRadPerSec?: number;
  /** Area damage radius on impact, px. */
  splashRadius?: number;
  /** Rounds fired per accepted shot (burst weapons); each uses one round of ammo. */
  burstCount?: number;
  /** Ms between the rounds of a burst. */
  burstIntervalMs?: number;
}

export const PLAYER_MAX_HP = 100;

/** A knife target must be within this angle of the aim direction (each side). */
export const KNIFE_FACING_HALF_ANGLE_RAD = Math.PI / 3;

/** Gun ladder, one weapon per tier: 8 pawns, 2 knights, 2 bishops, 2 rooks, queen, king. Starting values, to be tuned in playtests. */
export const WEAPONS: readonly Weapon[] = [
  { name: "Pistol", piece: "pawn", kind: "projectile", damage: 10, fireIntervalMs: 300, magazine: 12, reloadMs: 1200, projectileSpeed: 900, range: 900 },
  { name: "Revolver", piece: "pawn", kind: "projectile", damage: 12, fireIntervalMs: 450, magazine: 6, reloadMs: 1800, projectileSpeed: 1000, range: 1000 },
  { name: "Boing Blaster", piece: "pawn", kind: "projectile", damage: 8, fireIntervalMs: 400, magazine: 10, reloadMs: 1400, projectileSpeed: 700, range: 1600, bounces: 3 },
  { name: "Boomerang Gun", piece: "pawn", kind: "projectile", damage: 10, fireIntervalMs: 500, magazine: 8, reloadMs: 1400, projectileSpeed: 600, range: 1200, curveRadPerSec: 3.5 },
  { name: "Submachine Gun", piece: "pawn", kind: "projectile", damage: 8, fireIntervalMs: 80, magazine: 30, reloadMs: 1600, projectileSpeed: 2000, range: 800 },
  { name: "Pump Shotgun", piece: "pawn", kind: "projectile", damage: 14, fireIntervalMs: 900, magazine: 6, reloadMs: 2200, projectileSpeed: 1000, range: 450, pellets: 5, spreadRad: 0.35 },
  { name: "Double-Barrel Shotgun", piece: "pawn", kind: "projectile", damage: 10, fireIntervalMs: 700, magazine: 2, reloadMs: 1800, projectileSpeed: 1000, range: 400, pellets: 3, spreadRad: 0.25 },
  { name: "Burst Rifle", piece: "pawn", kind: "projectile", damage: 15, fireIntervalMs: 250, magazine: 24, reloadMs: 1700, projectileSpeed: 1200, range: 1000, burstCount: 3, burstIntervalMs: 70 },
  { name: "Assault Rifle", piece: "knight", kind: "projectile", damage: 25, fireIntervalMs: 120, magazine: 30, reloadMs: 1900, projectileSpeed: 1300, range: 1100 },
  { name: "Marksman Rifle", piece: "knight", kind: "projectile", damage: 25, fireIntervalMs: 600, magazine: 10, reloadMs: 2000, projectileSpeed: 1700, range: 1400 },
  { name: "Light Machine Gun", piece: "bishop", kind: "projectile", damage: 20, fireIntervalMs: 110, magazine: 60, reloadMs: 3200, projectileSpeed: 1300, range: 1100 },
  { name: "Sniper Rifle", piece: "bishop", kind: "projectile", damage: 40, fireIntervalMs: 1400, magazine: 5, reloadMs: 2400, projectileSpeed: 1900, range: 1600 },
  { name: "Laser Gun", piece: "rook", kind: "hitscan", damage: 12, fireIntervalMs: 600, magazine: 10, reloadMs: 1800, range: 1200 },
  { name: "Grenade Launcher", piece: "rook", kind: "projectile", damage: 35, fireIntervalMs: 1200, magazine: 4, reloadMs: 2400, projectileSpeed: 700, range: 800, splashRadius: 90 },
  { name: "Bazooka", piece: "queen", kind: "projectile", damage: 60, fireIntervalMs: 2000, magazine: 1, reloadMs: 3000, projectileSpeed: 500, range: 1400, splashRadius: 50 },
  { name: "Knife", piece: "king", kind: "melee", damage: Infinity, fireIntervalMs: 500, magazine: Infinity, reloadMs: 0, range: 40 },
];

export const MAX_WEAPON_TIER = WEAPONS.length - 1; // knife
