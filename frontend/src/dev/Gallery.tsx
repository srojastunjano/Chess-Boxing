import { useEffect, useState } from "react";
import type { TeamId } from "@chess-boxing/types/palette";
import type { Piece } from "@chess-boxing/types/weapons";
import { CharacterCanvas } from "../art/CharacterCanvas";
import {
  POSE_MS,
  deathPose,
  dizzyPhase,
  hitPose,
  hopPose,
  idlePose,
  lungePose,
  recoilPose,
  reloadPose,
  runPose,
  slumpPose,
  spawnPose,
  tierUpPose,
  withExpression,
  type Expression,
  type Pose,
} from "../art/pose";
import { Panel } from "../components/ui/Panel";

const PIECES: Piece[] = ["pawn", "knight", "bishop", "rook", "queen", "king"];
const TEAMS: TeamId[] = ["p1", "p2"];
const SIZES = [32, 64, 128, 192];
const EXPRESSIONS: Expression[] = ["neutral", "wince", "grin", "sweat", "fumble", "ko", "dizzy"];

/** One-shots play once from the button; run and slump loop until stopped. `aim` is the slider angle. */
const ANIMS = {
  hop: { ms: POSE_MS.hop, pose: (_t: number, p: number) => hopPose(p) },
  hit: { ms: POSE_MS.hit, pose: (_t: number, p: number) => hitPose(p) },
  recoil: { ms: POSE_MS.recoil, pose: (_t: number, p: number, aim: number) => recoilPose(p, 1, aim) },
  reload: { ms: POSE_MS.reload, pose: (_t: number, p: number) => reloadPose(p) },
  death: { ms: POSE_MS.death, pose: (_t: number, p: number) => deathPose(p) },
  spawn: { ms: POSE_MS.spawn, pose: (_t: number, p: number) => spawnPose(p) },
  tierUp: { ms: POSE_MS.tierUp, pose: (_t: number, p: number) => tierUpPose(p) },
  lunge: { ms: POSE_MS.lunge, pose: (_t: number, p: number, aim: number) => lungePose(p, aim) },
  run: { ms: Infinity, pose: (t: number) => runPose(t, 1) },
  slump: { ms: Infinity, pose: (t: number) => slumpPose(t) },
} satisfies Record<string, { ms: number; pose: (t: number, p: number, aim: number) => Pose }>;
type AnimKind = keyof typeof ANIMS;
const ANIM_LABELS: Record<AnimKind, string> = {
  hop: "Hop",
  hit: "Hit",
  recoil: "Recoil",
  reload: "Reload",
  death: "Death",
  spawn: "Spawn",
  tierUp: "Tier up",
  lunge: "Lunge",
  run: "Run",
  slump: "Slump",
};

/** Dev-only page at /?gallery: every piece x team, to review the character kit. */
export function Gallery() {
  const [size, setSize] = useState(128);
  const [expression, setExpression] = useState<Expression>("neutral");
  const [aim, setAim] = useState(Math.PI / 2);
  const [anim, setAnim] = useState<{ kind: AnimKind; start: number } | null>(null);
  const [facing, setFacing] = useState<1 | -1>(1);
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

  const elapsed = anim ? now - anim.start : 0;
  const playing = anim !== null && elapsed < ANIMS[anim.kind].ms;

  const poseFor = (seed: number) => {
    // a playing animation owns the face (hit winces, death is ko); the expression picker applies to the idle pose
    const posed = playing ? ANIMS[anim.kind].pose(elapsed, elapsed / ANIMS[anim.kind].ms, aim) : withExpression(idlePose(now, seed), expression);
    return { ...posed, aim, facing, dizzyPhase: playing ? posed.dizzyPhase : dizzyPhase(now) };
  };

  const play = (kind: AnimKind) => setAnim({ kind, start: performance.now() });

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
          {(Object.keys(ANIMS) as AnimKind[]).map((kind) => (
            <button key={kind} className="gallery-btn" onClick={() => play(kind)}>
              {ANIM_LABELS[kind]}
            </button>
          ))}
          <button className="gallery-btn" onClick={() => setAnim(null)}>
            Stop
          </button>
        </div>
        <div className="gallery-group">
          Facing
          {([1, -1] as const).map((f) => (
            <button key={f} className={`gallery-btn${f === facing ? " gallery-btn--on" : ""}`} onClick={() => setFacing(f)}>
              {f === 1 ? "right" : "left"}
            </button>
          ))}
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
