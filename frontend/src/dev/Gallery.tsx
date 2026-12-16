import { useEffect, useState } from "react";
import type { TeamId } from "@chess-boxing/types/palette";
import type { Piece } from "@chess-boxing/types/weapons";
import { CharacterCanvas } from "../art/CharacterCanvas";
import { hitPose, hopPose, idlePose, withExpression, type Expression } from "../art/pose";
import { Panel } from "../components/ui/Panel";

const PIECES: Piece[] = ["pawn", "knight", "bishop", "rook", "queen", "king"];
const TEAMS: TeamId[] = ["p1", "p2"];
const SIZES = [32, 64, 128, 192];
const EXPRESSIONS: Expression[] = ["neutral", "wince", "grin", "sweat", "fumble"];
const ANIM_MS = 500;

/** Dev-only page at /?gallery: every piece x team, to review the character kit. */
export function Gallery() {
  const [size, setSize] = useState(128);
  const [expression, setExpression] = useState<Expression>("neutral");
  const [aim, setAim] = useState(Math.PI / 2);
  const [anim, setAnim] = useState<{ kind: "hop" | "hit"; start: number } | null>(null);
  const [now, setNow] = useState(0);

  useEffect(() => {
    let raf = 0;
    const tick = (t: number) => {
      setNow(t);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);

  const progress = anim ? (now - anim.start) / ANIM_MS : 1;
  const playing = anim !== null && progress < 1;

  const poseFor = (seed: number) => {
    const base = playing ? (anim.kind === "hop" ? hopPose(progress) : hitPose(progress)) : idlePose(now, seed);
    const posed = playing && anim.kind === "hit" ? base : withExpression(base, expression);
    return { ...posed, aim };
  };

  const play = (kind: "hop" | "hit") => setAnim({ kind, start: performance.now() });

  return (
    <div className="gallery">
      <Panel variant="wood" className="gallery-controls">
        <div className="gallery-group">
          Size
          {SIZES.map((s) => (
            <button key={s} className={`gallery-btn${s === size ? " gallery-btn--on" : ""}`} onClick={() => setSize(s)}>
              {s}px
            </button>
          ))}
        </div>
        <div className="gallery-group">
          Expression
          {EXPRESSIONS.map((x) => (
            <button
              key={x}
              className={`gallery-btn${x === expression ? " gallery-btn--on" : ""}`}
              onClick={() => setExpression(x)}
            >
              {x}
            </button>
          ))}
        </div>
        <div className="gallery-group">
          <button className="gallery-btn" onClick={() => play("hop")}>
            Hop
          </button>
          <button className="gallery-btn" onClick={() => play("hit")}>
            Hit
          </button>
        </div>
        <label className="gallery-group">
          Aim {Math.round((aim * 180) / Math.PI)}&deg;
          <input
            type="range"
            min={-Math.PI}
            max={Math.PI}
            step={0.05}
            value={aim}
            onChange={(ev) => setAim(Number(ev.target.value))}
          />
        </label>
      </Panel>

      <div className="gallery-grid">
        {TEAMS.map((team, ti) =>
          PIECES.map((piece, pi) => (
            <figure key={`${team}-${piece}`} className="gallery-cell">
              <CharacterCanvas piece={piece} team={team} size={size} pose={poseFor(pi * 1.3 + ti * 0.7)} />
              <figcaption>
                {piece} &middot; {team}
              </figcaption>
            </figure>
          )),
        )}
      </div>

      <h3>Readability at 32px</h3>
      <div className="gallery-small">
        {TEAMS.map((team, ti) =>
          PIECES.map((piece, pi) => (
            <CharacterCanvas
              key={`${team}-${piece}`}
              piece={piece}
              team={team}
              size={32}
              pose={poseFor(pi * 1.3 + ti * 0.7)}
            />
          )),
        )}
      </div>
    </div>
  );
}
