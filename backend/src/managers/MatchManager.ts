import { EventEmitter } from "node:events";
import type { Phase, Player } from "../../../types/index.js";
import { blightRadius } from "@chess-boxing/types/arena";
import type { Vec2 } from "../services/GunGameService.js";
import { ChessManager, type Color } from "./ChessManager.js";
import { GunManager, type KillEvent } from "./GunManager.js";

export type MatchEvent = "phaseChange" | "matchEnd";
export type MatchListeners = Partial<Record<MatchEvent, (...args: unknown[]) => void>>;

export const PHASE_MS = 180_000;
export const GRACE_MS = 30_000;

export type WinReason = "checkmate" | "timeout" | "knife" | "stalemate" | "forfeit";

export interface MatchStats {
  kills: Record<string, number>;
  weaponTiers: Record<string, number>;
  chessTimeMs: Record<string, number>;
  moves: number;
}
export interface PhaseChangeEvent {
  phase: Phase;
  timeRemaining: number;
}
export interface MatchEndEvent {
  winner: string | null; // null = draw (stalemate with equal kills)
  reason: WinReason;
  stats: MatchStats;
}
export interface MatchState {
  phase: Phase;
  timeRemaining: number;
  fen: string;
  players: [Player, Player];
  ended: boolean;
  disconnected: Record<string, number>; // playerId -> grace ms remaining
}

// Lower index = higher priority: checkmate > timeout > knife kill > stalemate.
const PRIORITY: WinReason[] = ["checkmate", "timeout", "knife", "stalemate"];

/**
 * Server-controlled match: alternates 3-min chess / gun phases, freezes the
 * inactive game, detects win conditions and handles disconnect grace/forfeit.
 * Drive it with tick() at 60Hz. Player 1 plays white.
 */
export class MatchManager extends EventEmitter {
  phase: Phase = "chess";
  phaseTimeMs = PHASE_MS;
  chess: ChessManager | null = null;
  gun: GunManager | null = null;
  private players: [Player, Player] | null = null;
  private lastTick = 0;
  private started = false;
  private ended = false;
  private moves = 0;
  private candidates: MatchEndEvent[] = [];
  private disconnects = new Map<string, number>(); // id -> ms remaining

  constructor(
    listeners: MatchListeners = {},
    private readonly now: () => number = Date.now,
  ) {
    super();
    for (const [event, fn] of Object.entries(listeners)) {
      if (fn) this.on(event, fn);
    }
  }

  get isEnded(): boolean {
    return this.ended;
  }

  /** Initialize chess and gun games and begin in the chess phase. */
  startMatch(p1: Player, p2: Player): void {
    this.stop();
    this.players = [p1, p2];
    this.ended = false;
    this.started = true;
    this.moves = 0;
    this.candidates = [];
    this.disconnects.clear();
    this.phase = "chess";
    this.phaseTimeMs = PHASE_MS;
    this.lastTick = this.now();

    this.chess = new ChessManager({}, this.now);
    this.chess.on("checkmate", (c) => this.candidate("checkmate", c as Color));
    this.chess.on("timeout", (c) => this.candidate("timeout", c === "w" ? "b" : "w"));
    this.chess.on("stalemate", () => this.candidate("stalemate"));

    this.gun = new GunManager();
    this.gun.setPlayers(p1, p2, undefined, undefined, this.lastTick);
    this.gun.on("kill", (e) => {
      const k = e as KillEvent;
      if (k.win) this.candidate("knife", undefined, k.killerId);
    });
    this.gun.on("state", (s) => this.emit("gunState", s));

    this.chess.start();
    this.emit("phaseChange", { phase: this.phase, timeRemaining: this.phaseTimeMs } satisfies PhaseChangeEvent);
  }

  /** Advance timers; call every server tick (60Hz). */
  tick(): void {
    if (!this.started || this.ended || !this.chess) return;
    const t = this.now();
    let dt = t - this.lastTick;
    this.lastTick = t;

    this.chess.checkTimeout();
    this.flush();
    if (this.ended) return;

    this.tickDisconnects(dt);
    if (this.ended) return;

    // Projectiles only fly during gun phases: never step past the end of the current one.
    if (this.phase === "gun") this.gun?.step(t - Math.max(0, dt - this.phaseTimeMs));

    while (dt >= this.phaseTimeMs) {
      dt -= this.phaseTimeMs;
      this.switchPhase();
    }
    this.phaseTimeMs -= dt;
    this.gun?.setBlightRadius(this.phase === "gun" ? blightRadius(this.phaseTimeMs) : null);
  }

  /** Chess move from a player; only legal in the chess phase. */
  handleChessMove(playerId: string, from: string, to: string): { legal: boolean; error?: string } {
    if (!this.chess || !this.players || this.ended) return { legal: false, error: "No active match" };
    if (this.phase !== "chess") return { legal: false, error: "Not chess phase" };
    const color: Color = playerId === this.players[0].id ? "w" : "b";
    if (playerId !== this.players[0].id && playerId !== this.players[1].id) {
      return { legal: false, error: "Unknown player" };
    }
    const result = this.chess.makeMove(color, from, to);
    if (result.legal) this.moves++;
    // Draws other than stalemate (e.g. insufficient material) end chess without an event.
    if (this.chess.isOver && this.candidates.length === 0 && result.legal) this.candidate("stalemate");
    this.flush();
    return result;
  }

  handleGunMove(playerId: string, requested: Vec2): Vec2 | undefined {
    if (!this.gun || this.phase !== "gun" || this.ended) return undefined;
    return this.gun.handleMove(playerId, requested, this.now());
  }

  handleGunShot(shooterId: string, aim: Vec2, targetLatencyMs: number): boolean {
    if (!this.gun || this.phase !== "gun" || this.ended) return false;
    const hit = this.gun.handleShot(shooterId, aim, targetLatencyMs, this.now());
    this.flush();
    return hit;
  }

  handleGunReload(playerId: string): void {
    if (!this.gun || this.phase !== "gun" || this.ended) return;
    this.gun.handleReload(playerId, this.now());
  }

  /** Start the 30s grace period for a disconnected player. */
  handleDisconnect(playerId: string): void {
    if (!this.players || this.ended || this.disconnects.has(playerId)) return;
    if (playerId !== this.players[0].id && playerId !== this.players[1].id) return;
    this.disconnects.set(playerId, GRACE_MS);
  }

  /** Cancel the grace period if the player returns in time. */
  handleReconnect(playerId: string): void {
    this.disconnects.delete(playerId);
  }

  getState(): MatchState {
    const players = this.players;
    if (!players || !this.chess) throw new Error("Match not started");
    for (const [i, p] of players.entries()) p.chessTimeMs = this.chess.times[i === 0 ? "w" : "b"];
    return {
      phase: this.phase,
      timeRemaining: this.phaseTimeMs,
      fen: this.chess.fen,
      players,
      ended: this.ended,
      disconnected: Object.fromEntries(this.disconnects),
    };
  }

  /** Release timers. */
  stop(): void {
    this.gun?.stop();
    this.chess?.pause();
  }

  private switchPhase(): void {
    if (!this.chess || !this.gun) return;
    if (this.phase === "chess") {
      this.chess.pause(); // freeze chess clock
      this.phase = "gun";
      this.gun.start(this.now()); // resume gun state broadcast and projectile flight
    } else {
      this.gun.stop(); // freeze gun: no broadcasts, positions kept
      this.gun.setBlightRadius(null);
      this.phase = "chess";
      this.chess.start(); // resume clock from now (frozen time not charged)
    }
    this.phaseTimeMs = PHASE_MS;
    this.emit("phaseChange", { phase: this.phase, timeRemaining: this.phaseTimeMs } satisfies PhaseChangeEvent);
  }

  private tickDisconnects(dt: number): void {
    if (!this.players) return;
    for (const [id, left] of [...this.disconnects]) {
      const rem = left - dt;
      if (rem > 0) {
        this.disconnects.set(id, rem);
        continue;
      }
      const winner = this.players.find((p) => p.id !== id)!.id;
      this.finish({ winner, reason: "forfeit", stats: this.stats() });
      return;
    }
  }

  private candidate(reason: WinReason, chessWinnerColor?: Color, winnerId?: string): void {
    if (this.ended || !this.players) return;
    let winner: string | null = null;
    if (winnerId) winner = winnerId;
    else if (chessWinnerColor) winner = this.players[chessWinnerColor === "w" ? 0 : 1].id;
    else {
      const [a, b] = this.players;
      winner = a.kills > b.kills ? a.id : b.kills > a.kills ? b.id : null;
    }
    this.candidates.push({ winner, reason, stats: this.stats() });
  }

  /** Resolve collected win conditions by priority and end the match. */
  private flush(): void {
    if (this.ended || this.candidates.length === 0) return;
    const best = [...this.candidates].sort(
      (x, y) => PRIORITY.indexOf(x.reason) - PRIORITY.indexOf(y.reason),
    )[0]!;
    this.candidates = [];
    this.finish(best);
  }

  private finish(result: MatchEndEvent): void {
    this.ended = true;
    this.stop();
    this.emit("matchEnd", result);
  }

  private stats(): MatchStats {
    const stats: MatchStats = { kills: {}, weaponTiers: {}, chessTimeMs: {}, moves: this.moves };
    if (!this.players || !this.chess) return stats;
    for (const [i, p] of this.players.entries()) {
      stats.kills[p.id] = p.kills;
      stats.weaponTiers[p.id] = p.weaponTier;
      stats.chessTimeMs[p.id] = this.chess.times[i === 0 ? "w" : "b"];
    }
    return stats;
  }
}
