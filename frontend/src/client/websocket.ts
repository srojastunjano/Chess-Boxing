import type { JoinedPayload, JoinPayload, Message } from "../../../types/index";

export const WS_URL = "ws://localhost:8080";
export const GRACE_PERIOD_MS = 30_000;
const BASE_DELAY_MS = 1_000;
const MAX_DELAY_MS = 30_000;

export type ConnectionStatus = "connecting" | "connected" | "disconnected" | "error";

export interface ClientEvents {
  connect: undefined;
  disconnect: { reconnecting: boolean; attempt: number; delayMs: number };
  message: Message;
  error: string;
}

type Handler<K extends keyof ClientEvents> = (data: ClientEvents[K]) => void;

export interface WebSocketClient {
  connect(): void;
  send(message: Message): boolean;
  on<K extends keyof ClientEvents>(event: K, handler: Handler<K>): () => void;
  disconnect(): void;
}

export function backoffDelay(attempt: number): number {
  return Math.min(BASE_DELAY_MS * 2 ** attempt, MAX_DELAY_MS);
}

function isMessage(value: unknown): value is Message {
  return typeof value === "object" && value !== null && typeof (value as { type?: unknown }).type === "string";
}

export function createWebSocketClient(url: string = WS_URL): WebSocketClient {
  const handlers: { [K in keyof ClientEvents]: Set<Handler<K>> } = {
    connect: new Set(),
    disconnect: new Set(),
    message: new Set(),
    error: new Set(),
  };
  let socket: WebSocket | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let attempt = 0;
  let lostAt: number | null = null;
  let manualClose = false;
  let session: JoinPayload | null = null;

  function emit<K extends keyof ClientEvents>(event: K, data: ClientEvents[K]): void {
    (handlers[event] as Set<Handler<K>>).forEach((h) => h(data));
  }

  function clearTimer(): void {
    if (timer !== null) clearTimeout(timer);
    timer = null;
  }

  function open(): void {
    const ws = new WebSocket(url);
    socket = ws;
    ws.onopen = () => {
      attempt = 0;
      lostAt = null;
      emit("connect", undefined);
      // After a drop, resume the same player instead of joining as a stranger.
      if (session) {
        ws.send(JSON.stringify({ type: "join", payload: session } satisfies Message<"join", JoinPayload>));
      }
    };
    ws.onmessage = (ev: MessageEvent) => {
      try {
        const parsed: unknown = JSON.parse(String(ev.data));
        if (!isMessage(parsed)) return;
        if (parsed.type === "ping") {
          ws.send(JSON.stringify({ type: "pong", payload: parsed.payload }));
          return;
        }
        if (parsed.type === "joined") {
          const { roomCode, token } = parsed.payload as JoinedPayload;
          session = { roomCode, token };
        } else if (parsed.type === "matchEnd") {
          session = null;
        }
        emit("message", parsed);
      } catch {
        emit("error", "Received malformed message");
      }
    };
    ws.onclose = () => {
      if (socket !== ws) return;
      socket = null;
      if (manualClose) {
        emit("disconnect", { reconnecting: false, attempt: 0, delayMs: 0 });
        return;
      }
      if (lostAt === null) lostAt = Date.now();
      const delayMs = backoffDelay(attempt);
      const withinGrace = Date.now() - lostAt + delayMs <= GRACE_PERIOD_MS;
      emit("disconnect", { reconnecting: withinGrace, attempt: attempt + 1, delayMs });
      if (!withinGrace) {
        emit("error", "Could not reconnect to server");
        return;
      }
      attempt += 1;
      timer = setTimeout(open, delayMs);
    };
  }

  return {
    connect() {
      if (socket) return;
      clearTimer();
      manualClose = false;
      attempt = 0;
      lostAt = null;
      open();
    },
    send(message) {
      if (!socket || socket.readyState !== WebSocket.OPEN) return false;
      socket.send(JSON.stringify(message));
      return true;
    },
    on(event, handler) {
      const set = handlers[event] as Set<typeof handler>;
      set.add(handler);
      return () => {
        set.delete(handler);
      };
    },
    disconnect() {
      manualClose = true;
      session = null;
      clearTimer();
      const ws = socket;
      if (ws) ws.close();
      else emit("disconnect", { reconnecting: false, attempt: 0, delayMs: 0 });
    },
  };
}
