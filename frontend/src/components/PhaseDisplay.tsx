import type { Phase } from "../../../types/index";

export interface PhaseDisplayProps {
  phase: Phase;
  /** Phase time remaining in ms. */
  timeRemaining: number;
  /** Opponent's remaining chess time in ms (shown during chess phase). */
  opponentChessTimeMs: number;
  /** Opponent's weapon tier 0-19 (shown during gun phase). */
  opponentWeaponTier: number;
  opponentKills: number;
}

export function formatMmSs(ms: number): string {
  const t = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
}

export function PhaseDisplay({
  phase,
  timeRemaining,
  opponentChessTimeMs,
  opponentWeaponTier,
  opponentKills,
}: PhaseDisplayProps) {
  const isChess = phase === "chess";
  return (
    <div style={{ color: isChess ? "#1e66f5" : "#d20f39", textAlign: "center" }}>
      <h1 style={{ margin: 0, fontSize: "2.5rem" }}>{isChess ? "CHESS PHASE" : "GUN PHASE"}</h1>
      <div style={{ fontSize: "2rem", fontVariantNumeric: "tabular-nums" }}>{formatMmSs(timeRemaining)}</div>
      <div style={{ fontSize: "1rem" }}>
        {isChess
          ? `Opponent time: ${formatMmSs(opponentChessTimeMs)}`
          : `Opponent weapon: ${opponentWeaponTier} | Kills: ${opponentKills}`}
      </div>
    </div>
  );
}
