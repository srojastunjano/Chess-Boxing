import type { Phase } from "../../../types/index";
import type { TeamId } from "@chess-boxing/types/palette";
import { MAX_WEAPON_TIER, WEAPONS } from "@chess-boxing/types/weapons";
import { Panel } from "./ui/Panel";
import { CharacterCanvas } from "../art/CharacterCanvas";
import { TierLadder } from "./TierLadder";
import { clockState, formatLowTime, formatMmSs, roundTimerLow } from "./hud/helpers";
import { useUiUnit } from "./hud/useUiUnit";
import "./hud/hud.css";

export { formatMmSs };

export interface HudPlayer {
  team: TeamId;
  /** Weapon tier, 0-15. */
  tier: number;
  kills: number;
  chessTimeMs: number;
  isToMove: boolean;
  /** "You" | "Opponent" */
  label: string;
}

export interface HudStripProps {
  me: HudPlayer;
  opponent: HudPlayer;
  phase: Phase;
  /** Phase time remaining in ms. */
  timeRemaining: number;
}

/** Parchment sign with portrait, identity, kills and chess clock. You sit on the left, the opponent mirrored on the right. */
export function Nameplate({ player, phase, side }: { player: HudPlayer; phase: Phase; side: "me" | "opp" }) {
  const weapon = WEAPONS[Math.min(Math.max(player.tier, 0), MAX_WEAPON_TIER)];
  const state = clockState(player.chessTimeMs, phase === "chess" && player.isToMove);
  return (
    <Panel variant="parchment" className={`nameplate nameplate--${player.team} nameplate--${side}`}>
      <div className={`portrait portrait--${player.team}`}>
        <CharacterCanvas piece={weapon.piece} team={player.team} size={50} seed={side === "me" ? 0.3 : 1.1} />
      </div>
      <div className="nameplate-info">
        <div className="nameplate-label">{player.label}</div>
        <div className="nameplate-weapon" title={weapon.name}>{weapon.name}</div>
        <div className="nameplate-piece">{weapon.piece}</div>
      </div>
      <div className="kills" aria-label={`${player.kills} ${player.kills === 1 ? "kill" : "kills"}`}>
        <div>
          {player.kills}
          <small>{player.kills === 1 ? "kill" : "kills"}</small>
        </div>
      </div>
      <div className={`clock clock--${state}`} role="timer" title="Chess clock">
        {state === "low" || state === "flagged" ? formatLowTime(player.chessTimeMs) : formatMmSs(player.chessTimeMs)}
      </div>
    </Panel>
  );
}

/** Persistent top strip: both nameplates (stats and clocks always visible), phase banner with round timer, tier ladder. */
export function HudStrip({ me, opponent, phase, timeRemaining }: HudStripProps) {
  useUiUnit();
  return (
    <header className="hud">
      <Nameplate player={me} phase={phase} side="me" />
      <Panel variant="wood" className="phase-banner">
        <div className="phase-title">
          <span>{phase === "chess" ? "CHESS" : "GUN"}</span>
          <span className={`phase-timer${roundTimerLow(timeRemaining) ? " phase-timer--low" : ""}`}>
            {formatMmSs(timeRemaining)}
          </span>
        </div>
        <TierLadder
          tiers={[
            { team: me.team, tier: me.tier },
            { team: opponent.team, tier: opponent.tier },
          ]}
        />
      </Panel>
      <Nameplate player={opponent} phase={phase} side="opp" />
    </header>
  );
}
