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
  forfeit: "Opponent Forfeited",
};

const mmss = (ms: number): string => {
  const total = Math.max(0, Math.floor(ms / 1000));
  const m = String(Math.floor(total / 60)).padStart(2, "0");
  const s = String(total % 60).padStart(2, "0");
  return `${m}:${s}`;
};

export function VictoryScreen({ winner, reason, stats, onRematch, onReturn }: Props) {
  // Stats are keyed by player id, inserted in order [p1, p2] by the server.
  const [p1, p2] = Object.keys(stats.kills);
  const get = (rec: Record<string, number>, id: string | undefined): number =>
    (id !== undefined ? rec[id] : undefined) ?? 0;

  const headline =
    winner === null ? "Draw" : winner === p1 ? "Player 1 Wins!" : winner === p2 ? "Player 2 Wins!" : "Match Over";

  return (
    <section>
      <h1>{headline}</h1>
      <h2>{REASON_TEXT[reason]}</h2>
      <p>
        Final kills: P1: {get(stats.kills, p1)}, P2: {get(stats.kills, p2)}
      </p>
      <p>
        Final weapon tiers: P1 weapon: {get(stats.weaponTiers, p1)}, P2 weapon: {get(stats.weaponTiers, p2)}
      </p>
      <p>
        Chess time remaining: P1: {mmss(get(stats.chessTimeMs, p1))}, P2: {mmss(get(stats.chessTimeMs, p2))}
      </p>
      <p>Moves: {stats.moves}</p>
      <button type="button" onClick={onRematch}>
        Rematch
      </button>{" "}
      <button type="button" onClick={onReturn}>
        Return to Lobby
      </button>
    </section>
  );
}
