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
  /** Secret used to rebind this player to a new socket after a drop; never broadcast. */
  token: string;
  /** Smoothed round-trip time in ms (0 until the first pong). */
  rttMs: number;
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
      token: randomUUID(),
      rttMs: 0,
      player: { id, color, weaponTier: 0, kills: 0, chessTimeMs: INITIAL_CHESS_MS },
    };
    room.players.push(me);
    this.bySocket.set(socket, { room, me });
    return { ok: true, room, me };
  }

  /** Rebind the player owning `token` to a new socket. Only possible while that player is disconnected. */
  rejoin(socket: WebSocket, rawCode: unknown, token: string): JoinResult {
    const code = SessionStore.normalize(rawCode);
    if (!code) return { ok: false, error: "Invalid room code (expected 6 alphanumeric characters)" };
    if (this.bySocket.has(socket)) return { ok: false, error: "Already in a room" };
    const room = this.rooms.get(code);
    const me = room?.players.find((p) => p.token === token);
    if (!room || !me || !room.match) return { ok: false, error: "Cannot rejoin: unknown room or token" };
    if (this.bySocket.get(me.socket)?.me === me) return { ok: false, error: "Player is already connected" };
    me.socket = socket;
    this.bySocket.set(socket, { room, me });
    return { ok: true, room, me };
  }

  find(socket: WebSocket): { room: Room; me: RoomPlayer } | undefined {
    return this.bySocket.get(socket);
  }

  /** Remove a socket from its room. An empty room is deleted unless its match is running (players may rejoin within grace). */
  leave(socket: WebSocket): { room: Room; me: RoomPlayer; empty: boolean } | undefined {
    const entry = this.bySocket.get(socket);
    if (!entry) return undefined;
    this.bySocket.delete(socket);
    const { room, me } = entry;
    const empty = room.players.every((p) => !this.bySocket.has(p.socket));
    if (empty && !room.match) this.rooms.delete(room.code);
    return { room, me, empty };
  }

  removeRoom(room: Room): void {
    this.rooms.delete(room.code);
    for (const p of room.players) this.bySocket.delete(p.socket);
  }
}
