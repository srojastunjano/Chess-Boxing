import { WebSocket, WebSocketServer } from "ws";
import type { ChessMovePayload, GameState, GunMovePayload, Message, StatePayload, Vec2 } from "../../types/index.js";
import { TICK_MS } from "./managers/GunManager.js";
import {
  MatchManager,
  type MatchEndEvent,
  type PhaseChangeEvent,
} from "./managers/MatchManager.js";
import { SessionStore, type Room, type RoomPlayer } from "./session.js";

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
    };
  };
  const game: GameState = {
    matchId: room.matchId,
    phase: s.phase,
    players: s.players,
    fen: s.fen,
    gunState: { p1: gun(a), p2: gun(b) },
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

export function createServer(port = 8080): GameServer {
  const wss = new WebSocketServer({ port });
  const sessions = new SessionStore();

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
      const r = sessions.join(socket, payload.roomCode);
      if (!r.ok) {
        send(socket, "error", { message: r.error });
        return;
      }
      if (r.room.players.length === 2) startMatch(r.room, sessions);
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
      match.handleGunShot(me.id, payload.aim, 0);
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
      // Forfeit comes from the match's 30s grace timer; stop ticking when nobody is left.
      if (r.empty) r.room.match?.stop();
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

  return {
    wss,
    sessions,
    close() {
      clearInterval(tickTimer);
      for (const room of sessions.rooms.values()) room.match?.stop();
      wss.close();
    },
  };
}
