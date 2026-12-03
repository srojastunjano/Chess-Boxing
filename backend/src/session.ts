import { randomUUID } from "node:crypto";
import type { WebSocket } from "ws";
import type { Player } from "../../types/index.js";
import { MatchManager } from "./managers/MatchManager.js";

export const ROOM_CODE_RE = /^[A-Z0-9]{6}$/;
export const INITIAL_CHESS_MS = 900_000;

export interface RoomPlayer {
  id: string;
  socket: WebSocket;
  player: Player;
  color: "w" | "b";
}

export interface Room {
  code: string;
  matchId: string;
  players: RoomPlayer[]; // [0] = white / p1, [1] = black / p2
  match: MatchManager | null;
}

export type JoinResult = { ok: true; room: Room; me: RoomPlayer } | { ok: false; error: string };

/** In-memory room registry: 2 players per room, match starts when the second joins. */
export class SessionStore {
  readonly rooms = new Map<string, Room>();
  private readonly bySocket = new Map<WebSocket, { room: Room; me: RoomPlayer }>();

  static normalize(code: unknown): string | null {
    if (typeof code !== "string") return null;
    const c = code.trim().toUpperCase();
    return ROOM_CODE_RE.test(c) ? c : null;
  }

  join(socket: WebSocket, rawCode: unknown): JoinResult {
    const code = SessionStore.normalize(rawCode);
    if (!code) return { ok: false, error: "Invalid room code (expected 6 alphanumeric characters)" };
    if (this.bySocket.has(socket)) return { ok: false, error: "Already in a room" };

    let room = this.rooms.get(code);
    if (!room) {
      room = { code, matchId: randomUUID(), players: [], match: null };
      this.rooms.set(code, room);
    }
    if (room.players.length >= 2) return { ok: false, error: "Room is full" };

    const id = randomUUID();
    const color = room.players.length === 0 ? "w" : "b";
    const me: RoomPlayer = {
      id,
      socket,
      color,
      player: { id, color, weaponTier: 0, kills: 0, chessTimeMs: INITIAL_CHESS_MS },
    };
    room.players.push(me);
    this.bySocket.set(socket, { room, me });
    return { ok: true, room, me };
  }

  find(socket: WebSocket): { room: Room; me: RoomPlayer } | undefined {
    return this.bySocket.get(socket);
  }

  /** Remove a socket from its room; deletes the room once empty. */
  leave(socket: WebSocket): { room: Room; me: RoomPlayer; empty: boolean } | undefined {
    const entry = this.bySocket.get(socket);
    if (!entry) return undefined;
    this.bySocket.delete(socket);
    const { room, me } = entry;
    const empty = room.players.every((p) => !this.bySocket.has(p.socket));
    if (empty) this.rooms.delete(room.code);
    return { room, me, empty };
  }

  removeRoom(room: Room): void {
    this.rooms.delete(room.code);
    for (const p of room.players) this.bySocket.delete(p.socket);
  }
}
