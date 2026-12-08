import type { UseWebSocket } from "../hooks/useWebSocket";

export function ConnectionOverlay({ ws }: { ws: UseWebSocket }) {
  const overlay = { position: "fixed", inset: 0, background: "rgba(0,0,0,0.8)", color: "#fff", display: "grid", placeItems: "center" } as const;
  if (ws.status === "error") {
    return (
      <div role="alert" style={overlay}>
        <div>
          <p>Connection failed{ws.error ? `: ${ws.error}` : ""}</p>
          <button onClick={ws.reconnect}>Retry</button>
        </div>
      </div>
    );
  }
  if (ws.status === "disconnected" && ws.retry) {
    return (
      <div role="status" style={overlay}>
        <p>
          Connection lost. Reconnecting (attempt {ws.retry.attempt}, in {Math.round(ws.retry.delayMs / 1000)}s)...
        </p>
      </div>
    );
  }
  return null;
}
