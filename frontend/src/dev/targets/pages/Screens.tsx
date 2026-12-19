import { useState, type ReactNode } from "react";
import type { UseWebSocket } from "../../../hooks/useWebSocket";
import { DesignCanvas } from "../TargetHost";
import { ConnectionOverlay } from "../../../components/ConnectionOverlay";
import { HomeScreen } from "../../../components/HomeScreen";
import { VictoryScreen, type MatchStats, type WinReason } from "../../../components/VictoryScreen";
import { WaitingScreen } from "../../../components/WaitingScreen";
import { HudFrame } from "../ui/MockHud";

export const title = "Screens";

const TABS = ["Home", "Waiting", "Victory", "Connection lost"] as const;
const REASONS: WinReason[] = ["checkmate", "timeout", "knife", "stalemate", "forfeit"];
const CONNECTIONS = ["reconnecting", "failed"] as const;

// Sample data only; the screens themselves are the production components.
const STATS: MatchStats = {
  kills: { a: 7, b: 5 },
  weaponTiers: { a: 9, b: 8 },
  chessTimeMs: { a: 252_000, b: 0 },
  moves: 34,
};
const noop = () => {};
const wsStub = (over: Partial<UseWebSocket>): UseWebSocket => ({
  status: "disconnected", error: null, retry: null, lastMessage: null, send: () => false, reconnect: noop, ...over,
});

const Btn = ({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) => (
  <button type="button" role="tab" className="tui-btn" aria-selected={on} onClick={onClick}>{children}</button>
);

export default function ScreensTarget() {
  const [tab, setTab] = useState<(typeof TABS)[number]>("Home");
  const [reason, setReason] = useState<WinReason>("checkmate");
  const [conn, setConn] = useState<(typeof CONNECTIONS)[number]>("reconnecting");

  const screens: Record<(typeof TABS)[number], ReactNode> = {
    Home: <HomeScreen disabled={false} onJoin={noop} />,
    Waiting: <WaitingScreen roomCode="K7Q2MX" />,
    Victory: <VictoryScreen key={reason} winner="a" reason={reason} stats={STATS} onRematch={noop} onReturn={noop} />,
    "Connection lost": (
      <>
        <div style={{ position: "absolute", inset: 0 }}><HudFrame size="sm" phase="gun" /></div>
        <div>
          <ConnectionOverlay
            ws={conn === "failed" ? wsStub({ status: "error", error: "WebSocket closed" }) : wsStub({ retry: { attempt: 2, delayMs: 18_000 } })}
          />
        </div>
      </>
    ),
  };

  return (
    <>
      <div className="tui-bar" role="tablist">
        {TABS.map((t) => <Btn key={t} on={tab === t} onClick={() => setTab(t)}>{t}</Btn>)}
        {tab === "Victory" && <span>{REASONS.map((r) => <Btn key={r} on={reason === r} onClick={() => setReason(r)}>{r}</Btn>)}</span>}
        {tab === "Connection lost" && <span>{CONNECTIONS.map((c) => <Btn key={c} on={conn === c} onClick={() => setConn(c)}>{c}</Btn>)}</span>}
        <small>Production components with sample data; Home is live (type a code).</small>
      </div>
      <DesignCanvas width={1366} height={768}>
        <div className="tui-screen" style={{ display: "block", placeItems: "stretch", ["--scene-h" as string]: "762px" }}>{screens[tab]}</div>
      </DesignCanvas>
    </>
  );
}
