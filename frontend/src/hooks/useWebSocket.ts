import { useCallback, useEffect, useRef, useState } from "react";
import type { Message } from "../../../types/index";
import { createWebSocketClient } from "../client/websocket";
import type { ConnectionStatus, WebSocketClient } from "../client/websocket";

export interface UseWebSocket {
  status: ConnectionStatus;
  error: string | null;
  retry: { attempt: number; delayMs: number } | null;
  lastMessage: Message | null;
  send: (message: Message) => boolean;
  reconnect: () => void;
}

export function useWebSocket(onMessage?: (message: Message) => void): UseWebSocket {
  const clientRef = useRef<WebSocketClient | null>(null);
  const onMessageRef = useRef(onMessage);
  onMessageRef.current = onMessage;
  const [status, setStatus] = useState<ConnectionStatus>("connecting");
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState<UseWebSocket["retry"]>(null);
  const [lastMessage, setLastMessage] = useState<Message | null>(null);

  useEffect(() => {
    const client = createWebSocketClient();
    clientRef.current = client;
    const offs = [
      client.on("connect", () => {
        setStatus("connected");
        setError(null);
        setRetry(null);
      }),
      client.on("disconnect", (d) => {
        setStatus("disconnected");
        setRetry(d.reconnecting ? { attempt: d.attempt, delayMs: d.delayMs } : null);
      }),
      client.on("message", (m) => {
        setLastMessage(m);
        onMessageRef.current?.(m);
      }),
      client.on("error", (e) => {
        setError(e);
        setStatus("error");
      }),
    ];
    client.connect();
    return () => {
      offs.forEach((off) => off());
      client.disconnect();
      clientRef.current = null;
    };
  }, []);

  const send = useCallback((m: Message) => clientRef.current?.send(m) ?? false, []);

  const reconnect = useCallback(() => {
    const client = clientRef.current;
    if (!client) return;
    setError(null);
    setStatus("connecting");
    client.connect();
  }, []);

  return { status, error, retry, lastMessage, send, reconnect };
}
