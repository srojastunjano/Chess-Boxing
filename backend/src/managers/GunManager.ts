import { EventEmitter } from "node:events";
import type { Player } from "../../../types/index.js";
import { P1_SPAWN, P2_SPAWN } from "@chess-boxing/types/arena";
import {
  HISTORY_WINDOW_MS,
  WEAPONS,
  advanceWeapon,
  applyDamage,
  bindPlayer,
  initializeGame,
  isKnifeKill,
  knifeHits,
  processShot,
  respawnPlayer,
  unbindPlayer,
  validateMove,
  type PlayerGunState,
  type PositionSample,
  type Vec2,
} from "../services/GunGameService.js";

export type GunEvent = "shot" | "hit" | "kill" | "respawn" | "state";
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
export interface KillEvent {
  killerId: string;
  victimId: string;
  weaponTier: number; // killer's tier at time of kill
  killCount: number;
  win: boolean;
}
export interface RespawnEvent {
  playerId: string;
  position: Vec2;
}
export interface GunSnapshot {
  players: Record<string, PlayerGunState>;
}

interface Entry {
  player: Player;
  state: PlayerGunState;
  history: PositionSample[];
  lastMoveAt: number;
}

/** Gun game state: positions, weapon tiers, kills; 60Hz state broadcast via 'state' event. */
export class GunManager extends EventEmitter {
  private timer: NodeJS.Timeout | null = null;
  private entries = new Map<string, Entry>();
  private ended = false;

  constructor(listeners: GunListeners = {}) {
    super();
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
    this.ended = false;
    const s = initializeGame(p1Base, p2Base);
    for (const [player, state, base] of [
      [p1, s.p1, p1Base],
      [p2, s.p2, p2Base],
    ] as const) {
      bindPlayer(player, state, base);
      this.entries.set(player.id, {
        player,
        state,
        history: [{ t: now, pos: { ...state.position } }],
        lastMoveAt: now,
      });
    }
  }

  getState(id: string): PlayerGunState | undefined {
    return this.entries.get(id)?.state;
  }

  /** Validate and apply a move request (speed- and arena-clamped). */
  handleMove(id: string, requested: Vec2, now: number = Date.now()): Vec2 | undefined {
    const e = this.entries.get(id);
    if (!e || !e.state.alive || this.ended) return undefined;
    const pos = validateMove(e.state.position, requested, now - e.lastMoveAt);
    e.state.position = pos;
    e.lastMoveAt = now;
    this.record(e, now);
    return pos;
  }

  /** Resolve a shot: melee for the knife, else hitscan with server-rewind lag compensation. Returns true on a hit. */
  handleShot(
    shooterId: string,
    aim: Vec2,
    targetLatencyMs: number,
    now: number = Date.now(),
  ): boolean {
    if (this.ended) return false;
    const shooter = this.entries.get(shooterId);
    if (!shooter || !shooter.state.alive) return false;
    const target = [...this.entries.values()].find((e) => e.player.id !== shooterId);
    if (!target || !target.state.alive) return false;

    const origin = { ...shooter.state.position };
    this.emit("shot", { shooterId, aim, origin } satisfies ShotEvent);

    const weapon = WEAPONS[shooter.player.weaponTier]!;
    const hit =
      weapon.kind === "melee"
        ? knifeHits(origin, aim, target.state.position)
        : processShot(shooter.player, targetLatencyMs, target.state.position, {
            shooterPos: origin,
            aim,
            history: target.history,
            now,
          }).hit;
    if (!hit) return false;

    if (!applyDamage(target.state, weapon.damage)) {
      this.emit("hit", {
        shooterId,
        victimId: target.player.id,
        damage: weapon.damage,
        hp: target.state.hp,
      } satisfies HitEvent);
      return true;
    }

    const win = isKnifeKill(shooter.player);
    const weaponTier = shooter.player.weaponTier;
    advanceWeapon(shooter.player);
    target.state.alive = false;
    this.emit("kill", {
      killerId: shooterId,
      victimId: target.player.id,
      weaponTier,
      killCount: shooter.player.kills,
      win,
    } satisfies KillEvent);

    if (win) {
      this.ended = true;
      return true;
    }
    respawnPlayer(target.player);
    target.history = [{ t: now, pos: { ...target.state.position } }];
    target.lastMoveAt = now;
    this.emit("respawn", {
      playerId: target.player.id,
      position: { ...target.state.position },
    } satisfies RespawnEvent);
    return true;
  }

  start(): void {
    if (this.timer) return;
    this.timer = setInterval(() => this.tick(), TICK_MS);
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  /** Record positions for rewind and broadcast the current state. */
  tick(now: number = Date.now()): void {
    const players: Record<string, PlayerGunState> = {};
    for (const [id, e] of this.entries) {
      this.record(e, now);
      players[id] = { ...e.state, position: { ...e.state.position } };
    }
    this.emit("state", { players } satisfies GunSnapshot);
  }

  private record(e: Entry, now: number): void {
    e.history.push({ t: now, pos: { ...e.state.position } });
    const cutoff = now - HISTORY_WINDOW_MS;
    while (e.history.length > 2 && e.history[1]!.t < cutoff) e.history.shift();
  }
}
