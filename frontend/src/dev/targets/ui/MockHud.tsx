import { WEAPONS, type Piece, type Weapon } from "@chess-boxing/types/weapons";
import type { TeamId } from "@chess-boxing/types/palette";
import { Panel } from "../../../components/ui/Panel";
import { PIECE_GLYPH } from "../../../components/TierLadder";
import { CharacterCanvas } from "../../../art/CharacterCanvas";
import "./ui.css";

export type Phase = "chess" | "gun";
export interface MockPlayer { name: string; team: TeamId; kills: number; clockMs: number }
export const ME: MockPlayer = { name: "You", team: "p1", kills: 2, clockMs: 754_000 };
export const OPP: MockPlayer = { name: "Opponent", team: "p2", kills: 5, clockMs: 588_000 };

const mmss = (ms: number): string => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, "0")}`;
const lowTime = (ms: number): string => `0:${(ms / 1000).toFixed(1).padStart(4, "0")}`;
const px = (n: number): string => `${n}px`;

export function Nameplate({ p, side, state }: { p: MockPlayer; side: "me" | "opp"; state: "on" | "paused" | "low" }) {
  const w = WEAPONS[p.kills];
  const cls = { on: "tui-clock tui-clock--on", paused: "tui-clock tui-clock--paused", low: "tui-clock tui-clock--low" }[state];
  return (
    <Panel variant="parchment" className={`tui-np tui-np--${side} tui-np--${p.team}`}>
      <div className="tui-portrait"><CharacterCanvas piece={w.piece} team={p.team} size={50} /></div>
      <div className="tui-who"><b>{p.name}</b><span>{w.name}</span><i>{w.piece}</i></div>
      <div className="tui-kills" aria-label={`${p.kills} kills`}><div>{p.kills}<small>kills</small></div></div>
      <div className={cls} role="timer">{state === "low" ? lowTime(p.clockMs) : mmss(p.clockMs)}</div>
    </Panel>
  );
}

const GROUPS: Piece[][] = [];
WEAPONS.forEach((w, i) => { if (WEAPONS[i - 1]?.piece === w.piece) GROUPS[GROUPS.length - 1].push(w.piece); else GROUPS.push([w.piece]); });

/** 16 slots: tick per player for reached tiers, circle (you) / diamond (opponent) on the current one, dashed glyph on the next. */
export function Ladder({ a, b }: { a: MockPlayer; b: MockPlayer }) {
  let tier = 0;
  return (
    <div className="tui-ladder" aria-label={`Tier ${a.kills + 1} of 16 versus ${b.kills + 1}`}>
      {GROUPS.map((g, gi) => (
        <div className="tui-grp" key={gi}>
          {g.map((piece) => {
            const t = tier++;
            const cell = (pl: MockPlayer) =>
              pl.kills === t ? <i className={`tui-mark tui-mark--${pl.team}`} /> : <i className={`tui-tick${pl.kills > t ? ` tui-tick--${pl.team}` : ""}`} />;
            return (
              <div key={t} className={`tui-slot${piece === "king" ? " tui-slot--king" : ""}${a.kills + 1 === t ? " tui-slot--next" : ""}`} title={WEAPONS[t].name}>
                <div className="tui-glyph">{PIECE_GLYPH[piece]}</div>
                <div className="tui-ticks">{cell(a)}{cell(b)}</div>
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}

export function HudStrip({ phase, lowOpp }: { phase: Phase; lowOpp?: boolean }) {
  const meOn = phase === "chess";
  return (
    <header className="tui-hud">
      <Nameplate p={ME} side="me" state={meOn ? "on" : "paused"} />
      <Panel variant="wood" className="tui-banner">
        <div className="tui-title"><span>{phase === "chess" ? "CHESS" : "GUN"}</span><span className="tui-timer">{phase === "chess" ? "2:41" : "1:12"}</span></div>
        <Ladder a={ME} b={OPP} />
      </Panel>
      <Nameplate p={lowOpp ? { ...OPP, clockMs: 7_400 } : OPP} side="opp" state={lowOpp ? "low" : "paused"} />
    </header>
  );
}

export type GunState = "normal" | "low" | "reload";
const SAMPLES: Record<GunState, { w: Weapon; hp: number; ghost: number; ammo: number; reload?: number }> = {
  normal: { w: WEAPONS[2], hp: 82, ghost: 82, ammo: 7 },
  low: { w: WEAPONS[4], hp: 18, ghost: 34, ammo: 8 },
  reload: { w: WEAPONS[5], hp: 64, ghost: 64, ammo: 0, reload: 0.6 },
};

export function GunOverlay({ state, stage }: { state: GunState; stage?: boolean }) {
  const { w, hp, ghost, ammo, reload } = SAMPLES[state];
  const band = hp <= 25 ? "low" : hp <= 50 ? "mid" : "ok";
  return (
    <Panel variant="parchment" className={`tui-gun${stage ? " tui-gun--stage" : ""}`}>
      <div className="tui-icon" title={w.name}>
        <svg viewBox="0 0 48 28"><path d="M2 4h34l4 4h6v8h-8l-3 10h-9l2-10H18l-3 6H6l3-6H2z" /></svg>
      </div>
      <div className="tui-gun-body">
        <div className="tui-gun-name">{w.name}</div>
        <div className={`tui-hp tui-hp--${band}`}>
          <span aria-label="HP">♥</span>
          <div className="tui-hp-bar">
            <div className="tui-hp-ghost" style={{ width: `${ghost}%` }} />
            <div className="tui-hp-fill" style={{ width: `${hp}%` }} />
          </div>
          <span>{hp}{band === "low" ? "!" : ""}</span>
        </div>
        <div className="tui-ammo">
          {reload !== undefined ? (
            <><div className="tui-reload"><i style={{ width: `${reload * 100}%` }} /></div>RELOAD</>
          ) : w.magazine <= 12 ? (
            Array.from({ length: w.magazine }, (_, i) => <span key={i} className={`tui-pip${i < ammo ? "" : " tui-pip--empty"}`} />)
          ) : (
            <><b>{ammo}</b>/ {w.magazine}</>
          )}
        </div>
      </div>
    </Panel>
  );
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

/** The in-match screen: HUD strip over the board (chess) or arena (gun). Laid out at 1366x768 (sm) or 1536x864 and zoomed 1.25 (lg = 1920x1080). */
export function HudFrame({ size, phase, gun = "normal", lowOpp }: { size: "sm" | "lg"; phase: Phase; gun?: GunState; lowOpp?: boolean }) {
  return (
    <div className={`tui-frame tui-frame--${size}`}>
      <HudStrip phase={phase} lowOpp={lowOpp} />
      <div className="tui-stage">
        {phase === "chess" ? <><div className="tui-backdrop" /><Board /></> : <><Arena size={size} /><GunOverlay state={gun} stage /></>}
      </div>
    </div>
  );
}
