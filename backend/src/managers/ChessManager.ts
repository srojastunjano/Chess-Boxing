import { EventEmitter } from "node:events";
import {
  INCREMENT_MS,
  checkGameStatus,
  initializeGame,
  validateMove,
} from "../services/ChessService.js";

export type ChessEvent = "move" | "timeout" | "checkmate" | "stalemate";
export type ChessListeners = Partial<Record<ChessEvent, (...args: unknown[]) => void>>;
export type Color = "w" | "b";

export interface MoveRecord {
  from: string;
  to: string;
  fen: string;
  color: Color;
}

/**
 * Server-authoritative chess game (15+10). The clock only runs between
 * start() and pause(). Events: 'move', 'timeout', 'checkmate', 'stalemate'.
 */
export class ChessManager extends EventEmitter {
  fen: string;
  readonly history: MoveRecord[] = [];
  readonly times: Record<Color, number>;
  private running = false;
  private lastTick = 0;
  private over = false;

  constructor(
    listeners: ChessListeners = {},
    private readonly now: () => number = Date.now,
  ) {
    super();
    for (const [event, fn] of Object.entries(listeners)) {
      if (fn) this.on(event, fn);
    }
    const game = initializeGame();
    this.fen = game.fen;
    this.times = { w: game.whiteTime, b: game.blackTime };
  }

  get turn(): Color {
    return this.fen.split(" ")[1] === "b" ? "b" : "w";
  }

  get isOver(): boolean {
    return this.over;
  }

  start(): void {
    if (this.running || this.over) return;
    this.running = true;
    this.lastTick = this.now();
  }

  pause(): void {
    if (!this.running) return;
    this.deductElapsed();
    this.running = false;
  }

  /** Deducts elapsed time from the side to move; emits 'timeout' if it hits 0. Call from the server tick. */
  checkTimeout(): boolean {
    if (!this.running || this.over) return false;
    this.deductElapsed();
    return this.over;
  }

  makeMove(color: Color, from: string, to: string): { legal: boolean; error?: string } {
    if (this.over) return { legal: false, error: "Game is over" };
    if (color !== this.turn) return { legal: false, error: "Not your turn" };
    if (this.checkTimeout()) return { legal: false, error: "Out of time" };

    const result = validateMove(this.fen, from, to);
    if (!result.legal || !result.newFen) return { legal: false, error: result.error };

    if (this.running) this.times[color] += INCREMENT_MS;
    this.fen = result.newFen;
    const record: MoveRecord = { from, to, fen: this.fen, color };
    this.history.push(record);
    this.emit("move", record);

    const status = checkGameStatus(this.fen);
    if (status === "checkmate" || status === "stalemate") {
      this.over = true;
      this.running = false;
      this.emit(status, color);
    } else if (status === "draw") {
      this.over = true;
      this.running = false;
    }
    return { legal: true };
  }

  private deductElapsed(): void {
    const t = this.now();
    const side = this.turn;
    this.times[side] -= t - this.lastTick;
    this.lastTick = t;
    if (this.times[side] <= 0) {
      this.times[side] = 0;
      this.over = true;
      this.running = false;
      this.emit("timeout", side);
    }
  }
}
