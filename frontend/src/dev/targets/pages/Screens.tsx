import { useState, type ReactNode } from "react";
import type { Piece } from "@chess-boxing/types/weapons";
import type { TeamId } from "@chess-boxing/types/palette";
import { DesignCanvas } from "../TargetHost";
import { Panel } from "../../../components/ui/Panel";
import { CharacterCanvas } from "../../../art/CharacterCanvas";
import { hopPose, restPose, withExpression } from "../../../art/pose";
import { HudFrame } from "../ui/MockHud";

export const title = "Screens mock";

const TABS = ["Home", "Waiting", "Victory", "Connection lost"] as const;
const WIN = withExpression(hopPose(0.45), "grin");
const LOSE = { ...withExpression(restPose(), "wince"), squashX: 1.12, squashY: 0.88, lean: 0.45 };

const Char = ({ piece, team, size, pose }: { piece: Piece; team: TeamId; size: number; pose?: ReturnType<typeof restPose> }) => (
  <CharacterCanvas piece={piece} team={team} size={size} pose={pose} seed={team === "p1" ? 0.3 : 1.1} />
);
const Code = ({ chars }: { chars: string }) => (
  <div className="tui-code" aria-label={`Room code ${chars}`}>{Array.from({ length: 6 }, (_, i) => <span key={i}>{chars[i]}</span>)}</div>
);
const Sign = ({ title: t, children }: { title: string; children: ReactNode }) => (
  <Panel variant="wood" className="tui-sign"><h2>{t}</h2>{children}</Panel>
);

const SCREENS: Record<(typeof TABS)[number], ReactNode> = {
  Home: (
    <>
      <div>
        <h1 className="tui-logo">Chess-Boxing</h1>
        <Sign title="Join a match">
          <Code chars="K7Q" />
          <button type="button" className="tui-go tui-go--off" disabled>JOIN</button>
          <small>Enter the 6-character room code from your opponent.</small>
        </Sign>
      </div>
      <div className="tui-chars"><Char piece="knight" team="p1" size={200} /><Char piece="knight" team="p2" size={200} /></div>
    </>
  ),
  Waiting: (
    <>
      <Sign title="Waiting for your opponent">
        <Code chars="K7Q2MX" />
        <button type="button" className="tui-go">COPY CODE</button>
        <small>Send this code to a friend. The match starts when they join.</small>
      </Sign>
      <div className="tui-chars tui-chars--mid"><Char piece="pawn" team="p1" size={190} /><div style={{ opacity: 0.45, filter: "brightness(0)" }}><Char piece="pawn" team="p2" size={190} /></div></div>
    </>
  ),
  Victory: (
    <>
      <div>
        <Panel variant="wood" className="tui-ribbon">CHECKMATE</Panel>
        <h1 className="tui-logo" style={{ fontSize: 72, margin: "0 0 14px" }}>You win!</h1>
        <Panel variant="parchment" className="tui-stats">
          <table>
            <thead><tr><th /><th>You</th><th>Opponent</th></tr></thead>
            <tbody>
              <tr><td>Kills</td><td>7</td><td>5</td></tr>
              <tr><td>Final weapon</td><td>Marksman Rifle</td><td>Assault Rifle</td></tr>
              <tr><td>Chess time left</td><td>4:12</td><td>0:48</td></tr>
              <tr><td>Moves</td><td colSpan={2}>34</td></tr>
            </tbody>
          </table>
        </Panel>
        <p style={{ display: "flex", gap: 20, justifyContent: "center" }}><button type="button" className="tui-go">REMATCH</button><button type="button" className="tui-go tui-go--off">LOBBY</button></p>
      </div>
      <div className="tui-chars"><Char piece="king" team="p1" size={210} pose={WIN} /><Char piece="queen" team="p2" size={190} pose={LOSE} /></div>
    </>
  ),
  "Connection lost": (
    <>
      <div style={{ position: "absolute", inset: 0, zIndex: 0 }}><HudFrame size="sm" phase="gun" /></div>
      <div className="tui-dim" />
      <Sign title="Connection lost">
        <div className="tui-ring" role="timer" aria-label="18 seconds left"><b>18</b></div>
        <span>Reconnecting, attempt 2. Your seat is held for 18 s.</span>
        <button type="button" className="tui-go">RETRY NOW</button>
      </Sign>
    </>
  ),
};

export default function ScreensTarget() {
  const [tab, setTab] = useState<(typeof TABS)[number]>("Home");
  return (
    <>
      <div className="tui-bar" role="tablist">
        {TABS.map((t) => <button key={t} type="button" role="tab" className="tui-btn" aria-selected={tab === t} onClick={() => setTab(t)}>{t}</button>)}
        <small>Sample data only.</small>
      </div>
      <DesignCanvas width={1366} height={768}><div className="tui-screen">{SCREENS[tab]}</div></DesignCanvas>
    </>
  );
}
