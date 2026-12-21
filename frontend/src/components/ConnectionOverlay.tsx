import { useEffect, useState, type CSSProperties } from "react";
import type { UseWebSocket } from "../hooks/useWebSocket";
import { Sign } from "./screens/Sign";
import "./screens/screens.css";

/** Ring counting down to the next automatic reconnect attempt; remounted per attempt. */
function RetryRing({ delayMs }: { delayMs: number }) {
  const [left, setLeft] = useState(delayMs);
  useEffect(() => {
    const end = Date.now() + delayMs;
    const id = setInterval(() => setLeft(Math.max(0, end - Date.now())), 100);
    return () => clearInterval(id);
  }, [delayMs]);
  const seconds = Math.ceil(left / 1000);
  return (
    <div className="ring" role="timer" aria-label={`${seconds} seconds to next attempt`} style={{ "--ring": delayMs > 0 ? (left / delayMs) * 100 : 0 } as CSSProperties}>
      <b>{seconds}</b>
    </div>
  );
}

export function ConnectionOverlay({ ws }: { ws: UseWebSocket }) {
  if (ws.status === "error") {
    return (
      <div role="alert" className="conn">
        <Sign title="Could not connect">
          <p className="conn-error">Connection failed{ws.error ? `: ${ws.error}` : ""}</p>
          <button type="button" className="go" onClick={ws.reconnect}>
            Retry
          </button>
        </Sign>
      </div>
    );
  }
  if (ws.status === "disconnected" && ws.retry) {
    return (
      <div role="status" className="conn">
        <Sign title="Connection lost">
          <RetryRing key={ws.retry.attempt} delayMs={ws.retry.delayMs} />
          <span>
            Reconnecting (attempt {ws.retry.attempt}, in {Math.round(ws.retry.delayMs / 1000)}s)...
          </span>
        </Sign>
      </div>
    );
  }
  return null;
}
