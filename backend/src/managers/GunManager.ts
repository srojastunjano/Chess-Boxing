import { EventEmitter } from "node:events";
import type { Player, ProjectileState } from "../../../types/index.js";
import {
  ARENA_CENTER,
  BASE_PROTECTION_MS,
  BLIGHT_DPS,
  COVERS,
  COVER_MAX_HP,
  P1_SPAWN,
  P2_SPAWN,
  PLAYER_RADIUS,
  circleHitsRect,
  segmentBlocked,
  type Cover,
} from "@chess-boxing/types/arena";
import {
  HISTORY_WINDOW_MS,
  MAX_REWIND_MS,
  WEAPONS,
  advanceWeapon,
  applyDamage,
  bindPlayer,
  initializeGame,
  isInOwnBase,
  isKnifeKill,
  knifeHits,
  positionAt,
  processShot,
  respawnPlayer,
  unbindPlayer,
  validateMove,
  type PlayerGunState,
  type PositionSample,
  type Vec2,
} from "../services/GunGameService.js";
import {
  spawnProjectiles,
  stepProjectile,
  type Projectile,
  type ProjectileEnd,
  type ProjectileTarget,
} from "../services/ProjectileService.js";

export type GunEvent = "shot" | "hit" | "coverHit" | "kill" | "respawn" | "reload" | "state";
export type GunListeners = Partial<Record<GunEvent, (...args: unknown[]) => void>>;

export const TICK_MS = 16; // ~60Hz

export interface ShotEvent {
  shooterId: string;
  aim: Vec2;
  origin: Vec2;
}
/** A hit that damaged but did not kill; `hp` is the victim's remaining HP. */
export interface HitEvent {
  shooterId: string;
  victimId: string;
  damage: number;
  hp: number;
}
/** A shot struck breakable cover; `hp` is its remaining HP and `broken` is true once it reaches 0. */
export interface CoverHitEvent {
  coverId: number;
  hp: number;
  broken: boolean;
}
export interface KillEvent {
  killerId: string;
  victimId: string;
  weaponTier: number; // killer's tier at time of kill
  killCount: number;
  win: boolean;
  /** Set when the victim died to the blight rather than a shot; the killer is then the opponent. */
  cause?: "blight";
}
export interface RespawnEvent {
  playerId: string;
  position: Vec2;
}
/** A player started reloading; the magazine refills at `endsAt` (server ms). */
export interface ReloadEvent {
  playerId: string;
  endsAt: number;
}
export interface GunSnapshot {
  players: Record<string, PlayerGunState>;
  /** Current HP of each breakable cover, by cover id. */
  covers: Record<number, number>;
  /** Projectiles currently in flight. */
  projectiles: ProjectileState[];
  /** Radius of the safe circle around the arena center, or null when there is no blight. */
  blightRadius: number | null;
}

/** Rounds of a burst still to fire after the first, all from the original aim. */
interface PendingBurst {
  aim: Vec2;
  left: number;
  nextAt: number;
  latencyMs: number;
}

const WALLS = COVERS.filter((c) => c.kind === "wall");
const SPLASH_PROBE_PX = 0.5; // splash is measured from this far back along the flight, off a wall it just hit

interface Entry {
  player: Player;
  state: PlayerGunState;
  base: Vec2;
  /** Server ms at which spawn protection ends; start() pushes it back by the time spent frozen. */
  protectionEndsAt: number;
  history: PositionSample[];
  lastMoveAt: number;
  lastShotAt: number;
  reloadEndsAt: number;
  burst?: PendingBurst;
  /** Blight damage not yet applied to HP, in HP-ms (BLIGHT_DPS * ms); 1000 of it is one HP. */
  blightDebt: number;
}

/** Gun game state: positions, weapon tiers, kills; 60Hz state broadcast via 'state' event. */
export class GunManager extends EventEmitter {
  private timer: NodeJS.Timeout | null = null;
  private entries = new Map<string, Entry>();
  private ended = false;
  /** HP of breakable cover for the whole match; never reset by setPlayers, phases or respawns. */
  private coverHp = new Map<number, number>();
  /** Projectiles in flight. They persist across phase switches and are advanced only by step(). */
  private projectiles: Projectile[] = [];
  private nextProjectileId = 1;
  private lastStepAt = 0;
  private blight: number | null = null;

  constructor(listeners: GunListeners = {}) {
    super();
    for (const c of COVERS) {
      if (c.kind !== "wall") this.coverHp.set(c.id, COVER_MAX_HP[c.kind]);
    }
    for (const [event, fn] of Object.entries(listeners)) {
      if (fn) this.on(event, fn);
    }
  }

  /** Register both players at the shared spawns (default) and reset state. */
  setPlayers(
    p1: Player,
    p2: Player,
    p1Base: Vec2 = P1_SPAWN,
    p2Base: Vec2 = P2_SPAWN,
    now: number = Date.now(),
  ): void {
    for (const e of this.entries.values()) unbindPlayer(e.player);
    this.entries.clear();
    this.projectiles = [];
    this.lastStepAt = now;
    this.ended = false;
    const s = initializeGame(p1Base, p2Base);
    for (const [player, state, base] of [
      [p1, s.p1, p1Base],
      [p2, s.p2, p2Base],
    ] as const) {
      state.ammo = WEAPONS[player.weaponTier]!.magazine;
      bindPlayer(player, state, base);
      this.entries.set(player.id, {
        player,
        state,
        base: { ...base },
        protectionEndsAt: now + BASE_PROTECTION_MS,
        history: [{ t: now, pos: { ...state.position } }],
        lastMoveAt: now,
        lastShotAt: -Infinity,
        reloadEndsAt: 0,
        blightDebt: 0,
      });
    }
  }

  /** Walls plus breakable cover that still has HP; broken cover no longer blocks anything. */
  intactCovers(): readonly Cover[] {
    return COVERS.filter((c) => (this.coverHp.get(c.id) ?? 1) > 0);
  }

  /** Current HP by cover id, for breakable cover only. */
  coverState(): Record<number, number> {
    return Object.fromEntries(this.coverHp);
  }

  /** Projectiles in flight, as sent to clients. */
  projectileStates(): ProjectileState[] {
    return this.projectiles.map((p) => ({ id: p.id, x: p.pos.x, y: p.pos.y, weaponTier: p.weaponTier }));
  }

  /** Radius of the safe circle around the arena center, or null when there is no blight. */
  get blightRadius(): number | null {
    return this.blight;
  }

  /** Set (or clear, with null) the blight; while set, players outside the circle lose BLIGHT_DPS HP per second of step time. */
  setBlightRadius(radius: number | null): void {
    this.blight = radius;
  }

  getState(id: string): PlayerGunState | undefined {
    return this.entries.get(id)?.state;
  }

  /** Validate and apply a move request (speed- and arena-clamped). */
  handleMove(id: string, requested: Vec2, now: number = Date.now()): Vec2 | undefined {
    const e = this.entries.get(id);
    if (!e || !e.state.alive || this.ended) return undefined;
    const pos = validateMove(e.state.position, requested, now - e.lastMoveAt, this.intactCovers());
    e.state.position = pos;
    e.lastMoveAt = now;
    this.record(e, now);
    return pos;
  }

  /**
   * Resolve a shot: melee for the knife, hitscan (with server-rewind lag compensation) for the laser,
   * a lag-compensated projectile for every other weapon. Returns true on a hit, or for a projectile
   * shot, true once the shot is accepted (the projectile resolves over the following steps).
   */
  handleShot(
    shooterId: string,
    aim: Vec2,
    targetLatencyMs: number,
    now: number = Date.now(),
  ): boolean {
    if (this.ended) return false;
    const shooter = this.entries.get(shooterId);
    if (!shooter || !shooter.state.alive) return false;
    this.step(now); // bring existing projectiles up to date so the new ones start at `now`
    this.settleReload(shooter, now);
    const weapon = WEAPONS[shooter.player.weaponTier]!;
    if (now - shooter.lastShotAt < weapon.fireIntervalMs) return false;
    if (shooter.state.reloading || shooter.state.ammo <= 0) return false;
    const target = [...this.entries.values()].find((e) => e.player.id !== shooterId);
    if (!target || !target.state.alive) return false;

    shooter.lastShotAt = now;
    this.useRound(shooter, weapon.reloadMs, now);

    if (weapon.kind === "projectile") {
      // Lag compensation: fly each projectile for the shooter's one-way latency, against targets rewound by it.
      const latency = Math.min(MAX_REWIND_MS, Math.max(0, targetLatencyMs));
      if (weapon.burstCount && weapon.burstCount > 1 && shooter.state.ammo > 0) {
        shooter.burst = {
          aim,
          left: weapon.burstCount - 1,
          nextAt: now + weapon.burstIntervalMs!,
          latencyMs: latency,
        };
      }
      this.fireProjectiles(shooter, aim, latency, now, now);
      return true;
    }

    const origin = { ...shooter.state.position };
    this.emit("shot", { shooterId, aim, origin } satisfies ShotEvent);
    const covers = this.intactCovers();
    let hit: boolean;
    if (weapon.kind === "melee") {
      hit = knifeHits(origin, aim, target.state.position, covers, this.protectedBase(target, now));
    } else {
      const shot = processShot(
        shooter.player,
        targetLatencyMs,
        target.state.position,
        { shooterPos: origin, aim, history: target.history, now, protectedBase: this.protectedBase(target, now) },
        covers,
      );
      hit = shot.hit;
      if (shot.coverHit) this.damageCover(shot.coverHit, weapon.damage);
    }
    if (!hit) return false;
    this.applyHit(shooter, target, weapon.damage, true, now);
    return true;
  }

  /** Start a manual reload (R). Ignored if already reloading, the magazine is full, or the weapon is the knife. */
  handleReload(playerId: string, now: number = Date.now()): void {
    if (this.ended) return;
    const e = this.entries.get(playerId);
    if (!e || !e.state.alive) return;
    this.settleReload(e, now);
    const weapon = WEAPONS[e.player.weaponTier]!;
    if (e.state.reloading || e.state.ammo >= weapon.magazine) return;
    this.beginReload(e, weapon.reloadMs, now);
  }

  /** Begin the timed state broadcast; projectile flight, pending bursts and spawn protection resume from `now`, not from when they froze. */
  start(now: number = Date.now()): void {
    const frozenMs = Math.max(0, now - this.lastStepAt);
    for (const e of this.entries.values()) {
      if (e.burst) e.burst.nextAt += frozenMs;
      e.protectionEndsAt += frozenMs;
    }
    this.lastStepAt = now;
    if (this.timer) return;
    this.timer = setInterval(() => this.tick(), TICK_MS);
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  /**
   * Advance all projectiles by the time since the last step, then fire any burst rounds that have come due.
   * Callers must not call it while the gun game is frozen.
   */
  step(now: number = Date.now()): void {
    const dt = now - this.lastStepAt;
    if (dt <= 0) return;
    this.lastStepAt = now;
    if (this.ended) return;
    if (this.projectiles.length > 0) this.projectiles = this.advance(this.projectiles, dt, now, 0);
    this.fireBursts(now);
    this.applyBlight(dt, now);
  }

  /**
   * Damage every living player outside the blight circle for `dtMs` of gun time, ignoring spawn protection.
   * Fractions of HP carry over so the rate is exact. A death counts as a kill for the opponent but never wins.
   */
  private applyBlight(dtMs: number, now: number): void {
    if (this.blight === null) return;
    for (const victim of this.entries.values()) {
      if (this.ended) return;
      const { x, y } = victim.state.position;
      if (!victim.state.alive || Math.hypot(x - ARENA_CENTER.x, y - ARENA_CENTER.y) <= this.blight) continue;
      victim.blightDebt += dtMs * BLIGHT_DPS;
      const hp = Math.floor(victim.blightDebt / 1000);
      if (hp <= 0) continue;
      victim.blightDebt -= hp * 1000;
      if (!applyDamage(victim.state, hp)) continue;
      const killer = [...this.entries.values()].find((e) => e !== victim);
      if (killer) this.applyKill(killer, victim, false, now, "blight");
    }
  }

  /**
   * Fire the due rounds of each pending burst from the shooter's current position, spaced burstIntervalMs
   * apart. A round that finds the magazine empty or reloading, or a shooter who died, drops the rest of the burst.
   */
  private fireBursts(now: number): void {
    for (const e of this.entries.values()) {
      while (e.burst && e.burst.nextAt <= now && !this.ended) {
        const b = e.burst;
        if (!e.state.alive || e.state.reloading || e.state.ammo <= 0) {
          e.burst = undefined;
          break;
        }
        const weapon = WEAPONS[e.player.weaponTier]!;
        const firedAt = b.nextAt;
        b.left -= 1;
        b.nextAt += weapon.burstIntervalMs!;
        if (b.left <= 0) e.burst = undefined;
        this.useRound(e, weapon.reloadMs, firedAt);
        this.fireProjectiles(e, b.aim, b.latencyMs, firedAt, now);
      }
    }
  }

  /** Spend one round of ammo; an emptied magazine starts reloading. */
  private useRound(shooter: Entry, reloadMs: number, now: number): void {
    shooter.state.ammo -= 1;
    if (shooter.state.ammo <= 0) this.beginReload(shooter, reloadMs, now);
  }

  /**
   * Spawn one round's projectiles at the shooter's position, fired at `firedAt` and processed at `now`.
   * They fly for the elapsed time plus the shooter's latency, against targets rewound by that latency.
   */
  private fireProjectiles(shooter: Entry, aim: Vec2, latencyMs: number, firedAt: number, now: number): void {
    const origin = { ...shooter.state.position };
    this.emit("shot", { shooterId: shooter.player.id, aim, origin } satisfies ShotEvent);
    const spawned = spawnProjectiles(
      shooter.player.weaponTier,
      origin,
      aim,
      shooter.player.id,
      this.nextProjectileId,
    );
    this.nextProjectileId += spawned.length;
    this.projectiles.push(...this.advance(spawned, latencyMs + (now - firedAt), now, latencyMs));
  }

  /** Step projectiles, record positions for rewind and broadcast the current state. */
  tick(now: number = Date.now()): void {
    this.step(now);
    const players: Record<string, PlayerGunState> = {};
    for (const [id, e] of this.entries) {
      this.settleReload(e, now);
      this.record(e, now);
      e.state.protectionMs = Math.max(0, e.protectionEndsAt - now);
      players[id] = { ...e.state, position: { ...e.state.position } };
    }
    this.emit("state", {
      players,
      covers: this.coverState(),
      projectiles: this.projectileStates(),
      blightRadius: this.blight,
    } satisfies GunSnapshot);
  }

  /**
   * Fly each projectile for dtMs and resolve what it hits: breakable cover loses HP, the opponent takes
   * damage (and may die). Returns the projectiles still flying. Targets are positioned `rewindMs`
   * in the past (lag compensation for freshly fired projectiles), 0 for the current positions.
   */
  private advance(list: readonly Projectile[], dtMs: number, now: number, rewindMs: number): Projectile[] {
    const flying: Projectile[] = [];
    for (const p of list) {
      if (this.ended) break;
      const targets = [...this.entries.values()]
        .filter((e) => e.state.alive)
        .map((e) => ({
          id: e.player.id,
          pos: (rewindMs > 0 && positionAt(e.history, now - rewindMs)) || e.state.position,
          protectedBase: this.protectedBase(e, now),
        }));
      const { projectile, end } = stepProjectile(p, dtMs, this.intactCovers(), targets);
      if (!end) {
        flying.push(projectile);
        continue;
      }
      this.resolveEnd(projectile, end, targets, now);
    }
    return flying;
  }

  /**
   * Apply what a projectile's end does: damage breakable cover or the player it struck, and for a splash
   * weapon the area around the impact. A direct hit deals damage once; projectile kills never win.
   */
  private resolveEnd(p: Projectile, end: ProjectileEnd, targets: readonly ProjectileTarget[], now: number): void {
    const weapon = WEAPONS[p.weaponTier]!;
    const shooter = this.entries.get(p.ownerId);
    const splash = weapon.splashRadius ?? 0;
    if (end.kind === "cover" && splash === 0) this.damageCover(end.cover, weapon.damage);
    if (end.kind === "player") {
      const target = this.entries.get(end.targetId);
      if (shooter && target) this.applyHit(shooter, target, weapon.damage, false, now);
    }
    if (splash > 0) this.applySplash(p, splash, end.kind === "player", shooter, targets, now);
  }

  /**
   * Splash around the impact point: every intact breakable cover within `radius`, and the opponent if
   * within radius + PLAYER_RADIUS, not protected inside their base and not behind a wall. Never the shooter.
   * `directHit` skips the opponent, who was already damaged.
   */
  private applySplash(
    p: Projectile,
    radius: number,
    directHit: boolean,
    shooter: Entry | undefined,
    targets: readonly ProjectileTarget[],
    now: number,
  ): void {
    const damage = WEAPONS[p.weaponTier]!.damage;
    for (const c of this.intactCovers()) {
      if (c.kind !== "wall" && circleHitsRect(p.pos, radius, c)) this.damageCover(c, damage);
    }
    if (directHit || !shooter) return;
    const opponent = targets.find((t) => t.id !== p.ownerId);
    const target = opponent && this.entries.get(opponent.id);
    if (!opponent || !target) return;
    const speed = Math.hypot(p.vel.x, p.vel.y);
    const probe = {
      x: p.pos.x - (p.vel.x / speed) * SPLASH_PROBE_PX,
      y: p.pos.y - (p.vel.y / speed) * SPLASH_PROBE_PX,
    };
    const inRange = Math.hypot(opponent.pos.x - p.pos.x, opponent.pos.y - p.pos.y) <= radius + PLAYER_RADIUS;
    if (inRange && !(opponent.protectedBase && isInOwnBase(opponent.pos, opponent.protectedBase)) && !segmentBlocked(probe, opponent.pos, WALLS)) {
      this.applyHit(shooter, target, damage, false, now);
    }
  }

  /**
   * Shared hit flow for hitscan, melee and projectiles: damage the target; on death advance the killer,
   * refill their magazine, and respawn the victim. Only a knife kill (`canWin`) ends the match.
   */
  private applyHit(shooter: Entry, target: Entry, damage: number, canWin: boolean, now: number): void {
    const shooterId = shooter.player.id;
    if (!applyDamage(target.state, damage)) {
      this.emit("hit", {
        shooterId,
        victimId: target.player.id,
        damage,
        hp: target.state.hp,
      } satisfies HitEvent);
      return;
    }
    this.applyKill(shooter, target, canWin, now);
  }

  /** A killed target: advance the killer, refill their magazine, and respawn the victim unless the kill wins. */
  private applyKill(shooter: Entry, target: Entry, canWin: boolean, now: number, cause?: "blight"): void {
    const shooterId = shooter.player.id;
    const win = canWin && isKnifeKill(shooter.player);
    const weaponTier = shooter.player.weaponTier;
    advanceWeapon(shooter.player);
    this.refillMagazine(shooter);
    shooter.burst = undefined; // the rest of a burst belongs to the old weapon
    target.burst = undefined;
    target.state.alive = false;
    this.emit("kill", {
      killerId: shooterId,
      victimId: target.player.id,
      weaponTier,
      killCount: shooter.player.kills,
      win,
      ...(cause && { cause }),
    } satisfies KillEvent);

    if (win) {
      this.ended = true;
      return;
    }
    respawnPlayer(target.player);
    target.blightDebt = 0;
    target.protectionEndsAt = now + BASE_PROTECTION_MS;
    this.refillMagazine(target);
    target.history = [{ t: now, pos: { ...target.state.position } }];
    target.lastMoveAt = now;
    this.emit("respawn", {
      playerId: target.player.id,
      position: { ...target.state.position },
    } satisfies RespawnEvent);
  }

  /** The player's base while their spawn protection is running at `now`; undefined once it has expired. */
  private protectedBase(e: Entry, now: number): Vec2 | undefined {
    return now < e.protectionEndsAt ? e.base : undefined;
  }

  private beginReload(e: Entry, reloadMs: number, now: number): void {
    e.state.reloading = true;
    e.reloadEndsAt = now + reloadMs;
    this.emit("reload", { playerId: e.player.id, endsAt: e.reloadEndsAt } satisfies ReloadEvent);
  }

  /** Complete a reload whose time has elapsed (checked lazily on shot, reload and tick). */
  private settleReload(e: Entry, now: number): void {
    if (e.state.reloading && now >= e.reloadEndsAt) this.refillMagazine(e);
  }

  /** Full magazine for the current weapon; cancels any reload in progress. */
  private refillMagazine(e: Entry): void {
    e.state.ammo = WEAPONS[e.player.weaponTier]!.magazine;
    e.state.reloading = false;
  }

  private damageCover(cover: Cover, damage: number): void {
    const hp = this.coverHp.get(cover.id);
    if (hp === undefined) return; // walls are indestructible
    const next = Math.max(0, hp - damage);
    this.coverHp.set(cover.id, next);
    this.emit("coverHit", { coverId: cover.id, hp: next, broken: next === 0 } satisfies CoverHitEvent);
  }

  private record(e: Entry, now: number): void {
    e.history.push({ t: now, pos: { ...e.state.position } });
    const cutoff = now - HISTORY_WINDOW_MS;
    while (e.history.length > 2 && e.history[1]!.t < cutoff) e.history.shift();
  }
}
