import { MAX_WEAPON_TIER, WEAPONS } from "@chess-boxing/types/weapons";
import { hopPose, restPose, withExpression, type Pose } from "../art/pose";
import { formatMmSs } from "./HudStrip";
import { Panel } from "./ui/Panel";
import { SceneCharacter } from "./screens/SceneCharacter";
import "./screens/screens.css";

export type WinReason = "checkmate" | "timeout" | "knife" | "stalemate" | "forfeit";

export interface MatchStats {
  kills: Record<string, number>;
  weaponTiers: Record<string, number>;
  chessTimeMs: Record<string, number>;
  moves: number;
}

interface Props {
  winner: string | null;
  reason: WinReason;
  stats: MatchStats;
  onRematch: () => void;
  onReturn: () => void;
}

const REASON_TEXT: Record<WinReason, string> = {
  checkmate: "Checkmate",
  timeout: "Timeout",
  knife: "Knife Kill",
  stalemate: "Stalemate",
  forfeit: "Opponent left",
};

const ARMS_UP = -Math.PI / 2;
const WIN_POSE: Record<WinReason, Pose | undefined> = {
  checkmate: withExpression(hopPose(0.45), "grin"),
  timeout: { ...withExpression(restPose(), "grin"), aim: ARMS_UP },
  knife: withExpression(hopPose(0.45), "grin"),
  stalemate: undefined,
  forfeit: withExpression(hopPose(0.45), "grin"),
};
const SLUMP = { ...withExpression(restPose(), "wince"), squashX: 1.12, squashY: 0.88, lean: 0.45 };
const LOSE_POSE: Record<WinReason, Pose | undefined> = {
  checkmate: SLUMP,
  timeout: { ...SLUMP, expression: "sweat" },
  knife: { ...withExpression(restPose(), "wince"), squashX: 1.3, squashY: 0.72 },
  stalemate: undefined,
  forfeit: undefined,
};

/** The table row each result puts the emphasis on. */
const KEY_ROW: Record<WinReason, "kills" | "time" | "moves" | null> = {
  checkmate: "moves",
  timeout: "time",
  knife: "kills",
  stalemate: "kills",
  forfeit: null,
};

export function VictoryScreen({ winner, reason, stats, onRematch, onReturn }: Props) {
  // Stats are keyed by player id, inserted in order [p1, p2] by the server.
  const [p1, p2] = Object.keys(stats.kills);
  const get = (rec: Record<string, number>, id: string | undefined): number =>
    (id !== undefined ? rec[id] : undefined) ?? 0;
  const weapon = (id: string | undefined): string =>
    WEAPONS[Math.min(Math.max(get(stats.weaponTiers, id), 0), MAX_WEAPON_TIER)].name;

  const winnerName = winner === p1 ? "Player 1" : winner === p2 ? "Player 2" : null;
  const headline = winner === null ? "Draw" : winnerName ? `${winnerName} Wins!` : "Match Over";
  const winnerTeam = winner === p1 ? "p1" : winner === p2 ? "p2" : null;
  const poseFor = (team: "p1" | "p2"): Pose | undefined =>
    winnerTeam === null ? undefined : team === winnerTeam ? WIN_POSE[reason] : LOSE_POSE[reason];
  const noContest = reason === "forfeit" && winnerTeam !== null;

  const keyRow = KEY_ROW[reason];
  const rowClass = (row: string) => (keyRow === row ? "stats-key" : undefined);
  const clock = (id: string | undefined, team: "p1" | "p2") => {
    const ms = get(stats.chessTimeMs, id);
    return reason === "timeout" && winnerTeam !== null && team !== winnerTeam ? (
      <span className="stats-chip">{formatMmSs(ms)}</span>
    ) : (
      formatMmSs(ms)
    );
  };

  return (
    <section className="scene">
      <div className="scene-content">
        <Panel variant="wood" className="ribbon">
          {REASON_TEXT[reason]}
        </Panel>
        <h1 className="victory-headline">{headline}</h1>
        {reason === "stalemate" && winnerName && <p className="victory-sub">Decided on kills</p>}
        <Panel variant="parchment" className="stats">
          <table>
            <thead>
              <tr>
                <th />
                <th>Player 1</th>
                <th>Player 2</th>
              </tr>
            </thead>
            <tbody>
              <tr className={rowClass("kills")}>
                <td>Kills</td>
                <td>{get(stats.kills, p1)}</td>
                <td>{get(stats.kills, p2)}</td>
              </tr>
              {!noContest && (
                <>
                  <tr>
                    <td>Final weapon</td>
                    <td>{weapon(p1)}</td>
                    <td>{weapon(p2)}</td>
                  </tr>
                  <tr className={rowClass("time")}>
                    <td>Chess time left</td>
                    <td>{clock(p1, "p1")}</td>
                    <td>{clock(p2, "p2")}</td>
                  </tr>
                </>
              )}
              <tr className={rowClass("moves")}>
                <td>Moves</td>
                <td colSpan={2}>{stats.moves}</td>
              </tr>
            </tbody>
          </table>
        </Panel>
        <p className="victory-buttons">
          <button type="button" className="go" onClick={onRematch}>
            Rematch
          </button>
          <button type="button" className="go go--secondary" onClick={onReturn}>
            Return to Lobby
          </button>
        </p>
      </div>
      <div className="scene-chars">
        {noContest && winnerTeam === "p2" ? <Panel variant="wood" className="no-contest">No contest</Panel> : <SceneCharacter piece="king" team="p1" size={210} pose={poseFor("p1")} />}
        {noContest && winnerTeam === "p1" ? <Panel variant="wood" className="no-contest">No contest</Panel> : <SceneCharacter piece="king" team="p2" size={210} pose={poseFor("p2")} />}
      </div>
    </section>
  );
}
