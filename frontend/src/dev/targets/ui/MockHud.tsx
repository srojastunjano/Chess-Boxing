import { useEffect, useState, type CSSProperties } from "react";
import { WEAPONS, type Piece } from "@chess-boxing/types/weapons";
import type { TeamId } from "@chess-boxing/types/palette";
import { Panel } from "../../../components/ui/Panel";
import { GunHud } from "../../../components/GunHud";
import { HudStrip, type HudPlayer } from "../../../components/HudStrip";
import type { PlayerGunState } from "../../../game/arena";
import { CharacterCanvas } from "../../../art/CharacterCanvas";
import "./ui.css";

export type Phase = "chess" | "gun";
/** Sample players: tier 2 with 2 kills (you, forest) against tier 5 with 5 kills (opponent). */
export const ME: HudPlayer = { team: "p1", tier: 2, kills: 2, chessTimeMs: 754_000, isToMove: true, label: "You" };
export const OPP: HudPlayer = { team: "p2", tier: 5, kills: 5, chessTimeMs: 588_000, isToMove: false, label: "Opponent" };

const px = (n: number): string => `${n}px`;

export type GunState = "normal" | "low" | "reload";
const SAMPLES: Record<GunState, PlayerGunState> = {
  normal: { position: { x: 0, y: 0 }, weaponTier: 2, killCount: 2, alive: true, hp: 82, ammo: 7, reloading: false },
  low: { position: { x: 0, y: 0 }, weaponTier: 4, killCount: 4, alive: true, hp: 18, ammo: 8, reloading: false },
  reload: { position: { x: 0, y: 0 }, weaponTier: 5, killCount: 5, alive: true, hp: 64, ammo: 0, reloading: true },
};
/** HP before the hit that the low-HP sample just took, so its ghost bar is visible when it first appears. */
const LOW_BEFORE_HIT = 34;

/** Production GunHud fed sample state; the low sample starts at 34 HP and drops to 18 so the ghost bar plays. */
export function GunOverlay({ state, stage }: { state: GunState; stage?: boolean }) {
  const [hit, setHit] = useState(state !== "low");
  useEffect(() => {
    const t = window.setTimeout(() => setHit(true), 50);
    return () => window.clearTimeout(t);
  }, []);
  const me = state === "low" && !hit ? { ...SAMPLES.low, hp: LOW_BEFORE_HIT } : SAMPLES[state];
  return <GunHud me={me} team={ME.team} inline={!stage} />;
}

// Midgame position: you (forest, white) are in check from the bishop on c5; your king is selected.
const PIECES: [Piece, TeamId, string][] = [
  ["king", "p1", "g1"], ["rook", "p1", "a1"], ["queen", "p1", "d3"], ["bishop", "p1", "c4"], ["knight", "p1", "f3"],
  ["pawn", "p1", "a2"], ["pawn", "p1", "b2"], ["pawn", "p1", "g2"], ["pawn", "p1", "h2"],
  ["king", "p2", "e8"], ["queen", "p2", "d8"], ["rook", "p2", "a8"], ["rook", "p2", "h8"], ["bishop", "p2", "c5"], ["knight", "p2", "f6"],
  ["pawn", "p2", "a7"], ["pawn", "p2", "b7"], ["pawn", "p2", "d6"], ["pawn", "p2", "f7"], ["pawn", "p2", "g7"], ["pawn", "p2", "h7"],
];
const col = (sq: string): number => sq.charCodeAt(0) - 97;
const row = (sq: string): number => 8 - Number(sq[1]);
const SQ = 68;
const SELECTED = "g1", CHECK = "g1", LAST = ["b6", "c5"], LEGAL = ["f1", "h1"];

export function Board() {
  const at = (sq: string) => ({ x: col(sq) * SQ, y: row(sq) * SQ });
  return (
    <Panel variant="wood" className="tui-board">
      <div className="tui-grid">
        <svg viewBox={`0 0 ${SQ * 8} ${SQ * 8}`} aria-label="Chess board">
          <defs>
            <pattern id="tui-hatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="4" height="8" fill="var(--ink)" opacity="0.28" /></pattern>
            <radialGradient id="tui-check"><stop offset="0" stopColor="var(--blight-ember-red)" stopOpacity="0.95" /><stop offset="1" stopColor="var(--blight-ember-red)" stopOpacity="0" /></radialGradient>
          </defs>
          {Array.from({ length: 64 }, (_, i) => (
            <rect key={i} x={(i % 8) * SQ} y={Math.floor(i / 8) * SQ} width={SQ} height={SQ} fill={(i + Math.floor(i / 8)) % 2 ? "var(--board-dark)" : "var(--board-light)"} stroke="var(--ink)" strokeOpacity="0.18" />
          ))}
          <path d={`M0 ${SQ * 8}h${SQ * 1.1}q-${SQ * 0.5} -${SQ * 0.15} -${SQ * 0.7} -${SQ * 0.8}z`} fill="var(--earth-moss)" stroke="var(--ink)" strokeWidth="2" />
          <path d={`M${SQ * 8} ${SQ * 8}h-${SQ * 1.1}q${SQ * 0.5} -${SQ * 0.15} ${SQ * 0.7} -${SQ * 0.8}z`} fill="var(--earth-moss)" stroke="var(--ink)" strokeWidth="2" />
          <path d={`M0 0h${SQ * 1.1}q-${SQ * 0.5} ${SQ * 0.15} -${SQ * 0.7} ${SQ * 0.8}z`} fill="var(--blight-charred-gray)" stroke="var(--ink)" strokeWidth="2" />
          <path d={`M${SQ * 8} 0h-${SQ * 1.1}q${SQ * 0.5} ${SQ * 0.15} ${SQ * 0.7} ${SQ * 0.8}z`} fill="var(--blight-charred-gray)" stroke="var(--ink)" strokeWidth="2" />
          {LAST.map((s) => <g key={s}><rect {...at(s)} width={SQ} height={SQ} fill="var(--earth-hay-gold)" opacity="0.55" /><rect {...at(s)} width={SQ} height={SQ} fill="url(#tui-hatch)" /></g>)}
          <circle cx={at(CHECK).x + SQ / 2} cy={at(CHECK).y + SQ / 2} r={SQ * 0.62} fill="url(#tui-check)" />
          <rect {...at(SELECTED)} width={SQ} height={SQ} fill="none" stroke="var(--ink)" strokeWidth="5" />
          <rect x={at(SELECTED).x + 4} y={at(SELECTED).y + 4} width={SQ - 8} height={SQ - 8} fill="none" stroke="var(--parchment)" strokeWidth="3" strokeDasharray="7 5" />
          {LEGAL.map((s) => <circle key={s} cx={at(s).x + SQ / 2} cy={at(s).y + SQ / 2} r="10" fill="var(--ink)" fillOpacity="0.55" stroke="var(--parchment)" strokeWidth="3" />)}
        </svg>
        {PIECES.map(([piece, team, sq]) => (
          <div key={sq} style={{ position: "absolute", left: px(at(sq).x + SQ / 2 - 27), top: px(at(sq).y + SQ * 0.88 - 76) }}>
            <CharacterCanvas piece={piece} team={team} size={54} animate="none" />
          </div>
        ))}
      </div>
      {"abcdefgh".split("").map((f, i) => <span key={f} className="tui-coord" style={{ left: px(26 + i * SQ + SQ / 2 - 4), bottom: px(3) }}>{f}</span>)}
      {[8, 7, 6, 5, 4, 3, 2, 1].map((r, i) => <span key={r} className="tui-coord" style={{ left: px(8), top: px(26 + i * SQ + SQ / 2 - 9) }}>{r}</span>)}
    </Panel>
  );
}

const WALLS = [[44, 8, 3, 22], [48, 40, 3, 20], [50, 70, 3, 22], [40, 52, 6, 4]];
const TREES = [[22, 30], [70, 62], [30, 80], [78, 14]];
const BULLETS = [[34, 62], [44, 55], [57, 44]];

export function Arena({ size }: { size: "sm" | "lg" }) {
  const s = size === "sm" ? 0.84 : 0.96;
  const chr = (left: number, top: number, team: TeamId, piece: Piece, seed: number) => (
    <div style={{ left: `${left}%`, top: `${top}%`, translate: "-50% -87%" }}>
      <CharacterCanvas piece={piece} team={team} size={Math.round(56 * s)} seed={seed} />
    </div>
  );
  return (
    <div className="tui-arena">
      <div className="tui-base" style={{ left: 0, bottom: 0, background: "color-mix(in srgb, var(--team-p1-base) 45%, transparent)" }} />
      <div className="tui-base" style={{ right: 0, top: 0, background: "color-mix(in srgb, var(--team-p2-base) 45%, transparent)" }} />
      {WALLS.map(([l, t, w, h], i) => <div key={i} className="tui-wall" style={{ left: `${l}%`, top: `${t}%`, width: `${w}%`, height: `${h}%` }} />)}
      {TREES.map(([l, t], i) => <div key={i} className="tui-tree" style={{ left: `${l}%`, top: `${t}%`, width: `${5.5 * s}%`, aspectRatio: "1" }} />)}
      {BULLETS.map(([l, t], i) => <div key={i} className="tui-bullet" style={{ left: `${l}%`, top: `${t}%` }} />)}
      {chr(24, 74, "p1", WEAPONS[ME.kills].piece, 0.3)}
      {chr(66, 32, "p2", WEAPONS[OPP.kills].piece, 1.1)}
      <div className="tui-dusk" />
    </div>
  );
}

/** The in-match screen, built from the production HudStrip and GunHud: HUD strip over the board (chess) or arena (gun). Laid out at 1366x768 (sm) or 1536x864 and zoomed 1.25 (lg = 1920x1080). */
export function HudFrame({ size, phase, gun = "normal", lowOpp }: { size: "sm" | "lg"; phase: Phase; gun?: GunState; lowOpp?: boolean }) {
  const me: HudPlayer = { ...ME, isToMove: !lowOpp };
  const opp: HudPlayer = lowOpp ? { ...OPP, chessTimeMs: 7_400, isToMove: true } : OPP;
  return (
    // --u is 1 here: the lg frame is laid out at 1536x864 and zoomed 1.25, so the HUD must not scale a second time.
    <div className={`tui-frame tui-frame--${size}`} style={{ "--u": 1 } as CSSProperties}>
      <HudStrip me={me} opponent={opp} phase={phase} timeRemaining={phase === "chess" ? 161_000 : 72_000} />
      <div className="tui-stage">
        {phase === "chess" ? <><div className="tui-backdrop" /><Board /></> : <><Arena size={size} /><GunOverlay key={gun} state={gun} stage /></>}
      </div>
    </div>
  );
}
