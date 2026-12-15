import type { Phase } from "../../../types/index";
import type { TeamId } from "@chess-boxing/types/palette";
import { MAX_WEAPON_TIER, WEAPONS } from "@chess-boxing/types/weapons";
import { Panel } from "./ui/Panel";
import { CharacterCanvas } from "../art/CharacterCanvas";
import { TierLadder } from "./TierLadder";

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

export function formatMmSs(ms: number): string {
  const t = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
}

function Nameplate({ player, phase }: { player: HudPlayer; phase: Phase }) {
  const weapon = WEAPONS[Math.min(Math.max(player.tier, 0), MAX_WEAPON_TIER)];
  const clockActive = phase === "chess" && player.isToMove;
  return (
    <Panel variant="parchment" className={`nameplate nameplate--${player.team}`}>
      <div className={`portrait portrait--${player.team}`}>
        <CharacterCanvas piece={weapon.piece} team={player.team} size={50} />
      </div>
      <div className="nameplate-info">
        <div className="nameplate-label">{player.label}</div>
        <div className="nameplate-weapon">{weapon.name}</div>
        <div className="nameplate-piece">
          {weapon.piece} &middot; {player.kills} {player.kills === 1 ? "kill" : "kills"}
        </div>
      </div>
      <div className={`clock${clockActive ? " clock--active" : ""}`} title="Chess clock">
        {formatMmSs(player.chessTimeMs)}
      </div>
    </Panel>
  );
}

/** Persistent top strip: both nameplates (stats and clocks always visible), phase banner, tier ladder. */
export function HudStrip({ me, opponent, phase, timeRemaining }: HudStripProps) {
  return (
    <header className="hud">
      <Nameplate player={me} phase={phase} />
      <Panel variant="wood" className="phase-banner">
        <div className="phase-title">
          <span>{phase === "chess" ? "CHESS" : "GUN"}</span>
          <span className="phase-timer">{formatMmSs(timeRemaining)}</span>
        </div>
        <TierLadder
          tiers={[
            { team: me.team, tier: me.tier },
            { team: opponent.team, tier: opponent.tier },
          ]}
        />
      </Panel>
      <Nameplate player={opponent} phase={phase} />
    </header>
  );
}
