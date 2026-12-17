import { WebSocket, WebSocketServer } from "ws";
import type { ChessMovePayload, GameState, GunMovePayload, Message, StatePayload, Vec2 } from "../../types/index.js";
import { MAX_REWIND_MS } from "./services/GunGameService.js";
import { PLAYER_MAX_HP, WEAPONS } from "@chess-boxing/types/weapons";
import { TICK_MS } from "./managers/GunManager.js";
import {
  MatchManager,
  type MatchEndEvent,
  type PhaseChangeEvent,
} from "./managers/MatchManager.js";
import { SessionStore, type Room, type RoomPlayer } from "./session.js";

const PING_INTERVAL_MS = 1000;
const RTT_ALPHA = 0.2;
/** A socket that answers no ping for this many intervals is considered dead. */
const MISSED_PINGS_LIMIT = 3;

/** One-way latency estimate for lag compensation: half the RTT, clamped to the max rewind. */
export function oneWayLatencyMs(rttMs: number): number {
  return Math.min(MAX_REWIND_MS, Math.max(0, rttMs / 2));
}

export interface GameServer {
  wss: WebSocketServer;
  sessions: SessionStore;
  close(): void;
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;
const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const isVec = (v: unknown): v is Vec2 => isObj(v) && isNum(v.x) && isNum(v.y);

function send(socket: WebSocket, type: string, payload: unknown): void {
  if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type, payload } satisfies Message));
}

function broadcast(room: Room, type: string, payload: unknown): void {
  for (const p of room.players) send(p.socket, type, payload);
}

function buildState(room: Room, match: MatchManager, me: RoomPlayer): StatePayload {
  const s = match.getState();
  const [a, b] = room.players;
  const gun = (p: RoomPlayer | undefined) => {
    const g = p ? match.gun?.getState(p.id) : undefined;
    return {
      position: g ? { ...g.position } : { x: 0, y: 0 },
      weaponTier: g?.weaponTier ?? 0,
      killCount: g?.killCount ?? 0,
      alive: g?.alive ?? true,
      hp: g?.hp ?? PLAYER_MAX_HP,
      ammo: g?.ammo ?? WEAPONS[0]!.magazine,
      reloading: g?.reloading ?? false,
      protectionMs: g?.protectionMs ?? 0,
    };
  };
  const game: GameState = {
    matchId: room.matchId,
    phase: s.phase,
    players: s.players,
    fen: s.fen,
    gunState: { p1: gun(a), p2: gun(b) },
    coverHp: match.gun?.coverState() ?? {},
    projectiles: match.gun?.projectileStates() ?? [],
    blightRadius: match.gun?.blightRadius ?? null,
  };
  return {
    ...game,
    playerColor: me.color,
    whiteTime: s.players[0].chessTimeMs,
    blackTime: s.players[1].chessTimeMs,
  };
}

function startMatch(room: Room, sessions: SessionStore): void {
  const match = new MatchManager();
  room.match = match;
  match.on("phaseChange", (e) => broadcast(room, "phaseChange", e as PhaseChangeEvent));
  match.on("matchEnd", (e) => {
    broadcast(room, "matchEnd", e as MatchEndEvent);
    // Tick loop skips ended matches; free the room so the codes can be reused.
    sessions.removeRoom(room);
  });
  match.startMatch(room.players[0]!.player, room.players[1]!.player);
  // Gun broadcast timer is only needed for the manager's own 'state' event; the server drives 60Hz itself.
  match.gun?.stop();
}

/** Comma-separated origins (e.g. the ALLOWED_ORIGINS env var) to a list; undefined if none given. */
export function parseAllowedOrigins(raw: string | undefined): string[] | undefined {
  const list = (raw ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  return list.length > 0 ? list : undefined;
}

/** `allowedOrigins`: browser origins that may connect; undefined accepts any (local dev). */
export function createServer(
  port = 8080,
  pingIntervalMs = PING_INTERVAL_MS,
  allowedOrigins?: readonly string[],
): GameServer {
  const wss = new WebSocketServer({
    port,
    verifyClient: ({ origin }: { origin: string }) => !allowedOrigins || allowedOrigins.includes(origin),
  });
  const sessions = new SessionStore();
  const lastPongAt = new WeakMap<WebSocket, number>();
  const pingSentAt = new WeakMap<WebSocket, number>();

  const handleMessage = (socket: WebSocket, raw: string): void => {
    let msg: unknown;
    try {
      msg = JSON.parse(raw);
    } catch {
      send(socket, "error", { message: "Invalid JSON" });
      return;
    }
    if (!isObj(msg) || typeof msg.type !== "string") {
      send(socket, "error", { message: "Invalid message" });
      return;
    }
    const payload = isObj(msg.payload) ? msg.payload : {};

    if (msg.type === "join") {
      const rejoining = typeof payload.token === "string";
      const r = rejoining
        ? sessions.rejoin(socket, payload.roomCode, payload.token as string)
        : sessions.join(socket, payload.roomCode);
      if (!r.ok) {
        send(socket, rejoining ? "rejoinFailed" : "error", { message: r.error });
        return;
      }
      const { room, me } = r;
      lastPongAt.set(socket, performance.now());
      send(socket, "joined", { playerId: me.id, token: me.token, roomCode: room.code, color: me.color });
      if (rejoining && room.match) {
        room.match.handleReconnect(me.id);
        const { phase, timeRemaining } = room.match.getState();
        send(socket, "phaseChange", { phase, timeRemaining } satisfies PhaseChangeEvent);
        send(socket, "state", buildState(room, room.match, me));
      } else if (room.players.length === 2) startMatch(room, sessions);
      return;
    }

    if (msg.type === "pong") {
      lastPongAt.set(socket, performance.now());
      // RTT is timed from our own ping, never the client's echo. A client can still inflate it by
      // delaying pongs, bounded by MAX_REWIND_MS.
      const me = sessions.find(socket)?.me;
      const sentAt = pingSentAt.get(socket);
      if (me && sentAt !== undefined) {
        pingSentAt.delete(socket);
        const rtt = performance.now() - sentAt;
        me.rttMs = me.rttMs === 0 ? rtt : me.rttMs + RTT_ALPHA * (rtt - me.rttMs);
      }
      return;
    }

    const entry = sessions.find(socket);
    const match = entry?.room.match;
    if (!entry || !match) {
      send(socket, "move_rejected", { error: "No active match" });
      return;
    }
    const { me } = entry;

    if (msg.type === "chessMove") {
      const { from, to } = payload as Partial<ChessMovePayload>;
      if (typeof from !== "string" || typeof to !== "string") {
        send(socket, "move_rejected", { error: "Malformed chessMove" });
        return;
      }
      const res = match.handleChessMove(me.id, from, to);
      if (!res.legal) send(socket, "move_rejected", { error: res.error ?? "Illegal move" });
    } else if (msg.type === "gunMove") {
      const { direction, speed, position } = payload as Partial<GunMovePayload>;
      if (!isNum(speed) || !isVec(direction)) {
        send(socket, "move_rejected", { error: "Malformed gunMove" });
        return;
      }
      const cur = match.gun?.getState(me.id)?.position;
      if (!cur) return;
      // Client position is a prediction; the server clamps it by speed/arena. Fall back to direction.
      const requested = isVec(position)
        ? position
        : {
            x: cur.x + direction.x * speed * (TICK_MS / 1000),
            y: cur.y + direction.y * speed * (TICK_MS / 1000),
          };
      match.handleGunMove(me.id, requested);
    } else if (msg.type === "shot") {
      if (!isVec(payload.aim)) {
        send(socket, "move_rejected", { error: "Malformed shot" });
        return;
      }
      match.handleGunShot(me.id, payload.aim, oneWayLatencyMs(me.rttMs));
    } else if (msg.type === "reload") {
      match.handleGunReload(me.id);
    } else {
      send(socket, "error", { message: `Unknown message type: ${msg.type}` });
    }
  };

  wss.on("connection", (socket) => {
    socket.on("message", (data) => handleMessage(socket, data.toString()));
    socket.on("close", () => {
      const r = sessions.leave(socket);
      if (!r) return;
      r.room.match?.handleDisconnect(r.me.id);
      // Forfeit comes from the match's 30s grace timer, which keeps ticking while the room is kept.
    });
  });

  // 60Hz tick: advance every match, then broadcast state to each player.
  const tickTimer = setInterval(() => {
    for (const room of [...sessions.rooms.values()]) {
      const match = room.match;
      if (!match || match.isEnded) continue;
      match.tick();
      if (match.isEnded) continue;
      for (const p of room.players) send(p.socket, "state", buildState(room, match, p));
    }
  }, TICK_MS);

  const pingTimer = setInterval(() => {
    const now = performance.now();
    for (const room of sessions.rooms.values()) {
      for (const p of room.players) {
        if (sessions.find(p.socket)?.me !== p) continue; // disconnected, in grace
        // Half-open socket: terminate so the normal close path starts the grace period.
        if (now - (lastPongAt.get(p.socket) ?? now) > MISSED_PINGS_LIMIT * pingIntervalMs) p.socket.terminate();
        else {
          pingSentAt.set(p.socket, now);
          send(p.socket, "ping", { t: now });
        }
      }
    }
  }, pingIntervalMs);

  return {
    wss,
    sessions,
    close() {
      clearInterval(tickTimer);
      clearInterval(pingTimer);
      for (const room of sessions.rooms.values()) room.match?.stop();
      wss.close();
    },
  };
}
