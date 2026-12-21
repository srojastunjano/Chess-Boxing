import { PALETTE, type TeamId } from "@chess-boxing/types/palette";
import type { Piece } from "@chess-boxing/types/weapons";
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
  restPose,
  runPose,
  slumpPose,
  spawnPose,
  tierUpPose,
  withExpression,
  type Expression,
  type Pose,
} from "../../../art/pose";
import { PIECE_SPECS } from "../../../art/pieces";
import { Sprite, groundY, measure, useClock } from "../characters/helpers";
import "../characters/characters.css";

export const title = "Character sheet";

const PIECES: Piece[] = ["pawn", "knight", "bishop", "rook", "queen", "king"];
const TEAMS: TeamId[] = ["p1", "p2"];
const EXPRESSIONS: Expression[] = ["neutral", "wince", "grin", "sweat", "fumble", "ko", "dizzy"];
const TRIGGERS: Record<Expression, string> = {
  neutral: "idle, waiting",
  wince: "hit",
  grin: "kill, capture",
  sweat: "low HP, in check",
  fumble: "reload",
  ko: "death, checkmate loser",
  dizzy: "respawn, post-checkmate",
};
const DEUTAN = "0.367 0.861 -0.228 0 0  0.280 0.673 0.047 0 0  -0.012 0.043 0.969 0 0  0 0 0 1 0";

const pct = (x: number) => `${Math.round(x * 100)}%`;

/** A looping demo: one-shots get 500 ms of rest between plays, time-based poses run continuously. */
function Loop({ label, ms, pose, piece = "pawn" }: { label: string; ms: number; pose: (t: number, p: number) => Pose; piece?: Piece }) {
  const t = useClock();
  const p = (t % (ms + 500)) / ms;
  return (
    <div className="tchar-cell">
      <Sprite piece={piece} team={PALETTE.team.p1} size={112} pose={pose(t, Math.min(p, 1))} />
      {label}
    </div>
  );
}

function Dizzy({ piece = "pawn", size }: { piece?: Piece; size: number }) {
  const t = useClock();
  return <Sprite piece={piece} team={PALETTE.team.p1} size={size} pose={{ ...withExpression(restPose(), "dizzy"), dizzyPhase: dizzyPhase(t) }} />;
}

function Film({ title: label, frames, pose, ms }: { title: string; frames: number[]; pose: (p: number) => Pose; ms: number }) {
  return (
    <div className="tchar-film">
      <b>{label}</b>
      {frames.map((p) => (
        <div key={p} className="tchar-cell">
          <Sprite piece="pawn" team={PALETTE.team.p1} size={88} pose={pose(p)} />
          {Math.round(p * ms)} ms
          <br />
          sy {pose(p).squashY.toFixed(2)}
        </div>
      ))}
    </div>
  );
}

function Views({ filter, label }: { filter?: string; label: string }) {
  return (
    <figure className="tchar-view">
      <div style={filter ? { filter } : undefined}>
        {TEAMS.map((team) => (
          <div key={team} className="tchar-row">
            {PIECES.map((piece) => (
              <Sprite key={piece} piece={piece} size={64} team={PALETTE.team[team]} />
            ))}
          </div>
        ))}
      </div>
      <figcaption>{label}</figcaption>
    </figure>
  );
}

export default function CharactersTarget() {
  const king = measure("king").top;
  const SIZE = 128;
  const aims = Array.from({ length: 8 }, (_, i) => (i * Math.PI) / 4);
  return (
    <div className="tchar">
      <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden>
        <filter id="tchar-deutan">
          <feColorMatrix type="matrix" values={DEUTAN} />
        </filter>
      </svg>

      <h3>(a) Lineup, 128 px, with king-height guide</h3>
      {TEAMS.map((team) => (
        <div key={team} className="tchar-stage">
          <div className="tchar-row tchar-guided">
            <span className="tchar-guide" style={{ top: groundY(SIZE) - king * SIZE }}>king top</span>
            {PIECES.map((piece) => (
              <div key={piece} className="tchar-cell">
                <Sprite piece={piece} team={PALETTE.team[team]} size={SIZE} />
                {piece}: {pct(measure(piece).top / king)}
              </div>
            ))}
          </div>
        </div>
      ))}

      <h3>(b) Silhouettes, 32 and 64 px (solid ink): forest rounded, ember angular</h3>
      <div className="tchar-stage">
        {[32, 64].flatMap((size) =>
          TEAMS.map((team) => (
            <div key={size + team} className="tchar-row">
              {PIECES.map((piece) => (
                <Sprite key={piece} piece={piece} team={PALETTE.team[team]} size={size} silhouette />
              ))}
            </div>
          )),
        )}
        {TEAMS.map((team) => (
          <div key={team} className="tchar-row">
            {PIECES.map((piece) => (
              <Sprite key={piece} piece={piece} team={PALETTE.team[team]} size={32} />
            ))}
          </div>
        ))}
      </div>

      <h3>(c) Expressions (the dizzy spiral turns once per {POSE_MS.spawn + 100} ms)</h3>
      <div className="tchar-stage tchar-row">
        {EXPRESSIONS.map((x) => (
          <div key={x} className="tchar-cell">
            {x === "dizzy" ? <Dizzy size={SIZE} /> : <Sprite piece="pawn" team={PALETTE.team.p1} size={SIZE} pose={withExpression(restPose(), x)} />}
            {x}
            <br />
            {TRIGGERS[x]}
          </div>
        ))}
      </div>

      <h3>(d) Animation: loops and one-shots (one-shots repeat after 500 ms of rest)</h3>
      <div className="tchar-stage">
        <div className="tchar-row">
          <Loop label={`idle ${POSE_MS.idle} ms loop`} ms={POSE_MS.idle} pose={(t) => idlePose(t)} />
          <Loop label={`hop ${POSE_MS.hop} ms`} ms={POSE_MS.hop} pose={(_, p) => hopPose(p)} />
          <Loop label={`hit ${POSE_MS.hit} ms`} ms={POSE_MS.hit} pose={(_, p) => hitPose(p)} />
          <Loop label={`run ${POSE_MS.run} ms loop, vx 1`} ms={POSE_MS.run} pose={(t) => runPose(t, 1)} />
          <Loop label={`run, vx -1`} ms={POSE_MS.run} pose={(t) => runPose(t, -1)} />
          <Loop label={`recoil ${POSE_MS.recoil} ms (aim right)`} ms={POSE_MS.recoil} pose={(_, p) => recoilPose(p, 1, 0)} />
          <Loop label={`reload ${POSE_MS.reload} ms`} ms={POSE_MS.reload} pose={(_, p) => reloadPose(p)} />
        </div>
        <div className="tchar-row">
          <Loop label={`death ${POSE_MS.death} ms`} ms={POSE_MS.death} pose={(_, p) => deathPose(p)} />
          <Loop label={`spawn ${POSE_MS.spawn} ms`} ms={POSE_MS.spawn} pose={(_, p) => spawnPose(p)} />
          <Loop label={`tier-up ${POSE_MS.tierUp} ms`} ms={POSE_MS.tierUp} pose={(_, p) => tierUpPose(p)} />
          <Loop label={`lunge ${POSE_MS.lunge} ms (right)`} ms={POSE_MS.lunge} pose={(_, p) => lungePose(p, 0)} />
          <Loop label="slump loop (loser)" ms={POSE_MS.idle} pose={(t) => slumpPose(t)} />
          <Loop label="slump, ko" ms={POSE_MS.idle} pose={(t) => slumpPose(t, 0, "ko")} />
        </div>
        <Film title="hop" frames={[0, 0.18, 0.3, 0.5, 0.78, 0.9, 1]} pose={hopPose} ms={POSE_MS.hop} />
        <Film title="hit" frames={[0, 0.1, 0.3, 0.55, 1]} pose={hitPose} ms={POSE_MS.hit} />
        <Film title="death" frames={[0, 0.15, 0.35, 0.55, 0.75, 1]} pose={deathPose} ms={POSE_MS.death} />
        <Film title="spawn" frames={[0, 0.2, 0.4, 0.7, 1]} pose={spawnPose} ms={POSE_MS.spawn} />
        <Film title="tier-up" frames={[0, 0.2, 0.4, 0.55, 0.75, 1]} pose={tierUpPose} ms={POSE_MS.tierUp} />
        <Film title="lunge" frames={[0, 0.25, 0.5, 0.75, 1]} pose={(p) => lungePose(p, 0)} ms={POSE_MS.lunge} />
        <Film title="reload" frames={[0, 0.2, 0.6, 0.75, 1]} pose={reloadPose} ms={POSE_MS.reload} />
      </div>

      <h3>(e) Facing: the knight mirrors its muzzle and mane with pose.facing</h3>
      <div className="tchar-stage tchar-row">
        {([1, -1] as const).map((facing) => (
          <div key={facing} className="tchar-cell">
            <Sprite piece="knight" team={PALETTE.team.p1} size={SIZE} pose={{ ...restPose(), facing }} />
            <Sprite piece="knight" team={PALETTE.team.p2} size={SIZE} pose={{ ...restPose(), facing }} />
            facing {facing}
          </div>
        ))}
      </div>

      <h3>(f) Team ID at 64 px: color / simulated deuteranopia / grayscale (top row forest, bottom ember)</h3>
      <div className="tchar-views">
        <Views label="Color" />
        <Views filter="url(#tchar-deutan)" label="Deuteranopia (simulated)" />
        <Views filter="grayscale(1)" label="Grayscale" />
      </div>

      <h3>(g) Weapon hold Proposal: pivot at shoulder height, grip 0.28 size out along the aim</h3>
      <div className="tchar-stage tchar-row">
        {aims.map((aim) => (
          <div key={aim} className="tchar-cell">
            <Sprite
              piece="pawn"
              team={PALETTE.team.p1}
              size={88}
              pose={{ ...restPose(), aim }}
              extra={(ctx) => {
                const [px, py] = [0, PIECE_SPECS.pawn.shoulder[1] * 88];
                const [gx, gy] = [px + Math.cos(aim) * 0.28 * 88, py + Math.sin(aim) * 0.28 * 88];
                ctx.strokeStyle = PALETTE.blight.moltenOrange;
                ctx.fillStyle = PALETTE.blight.moltenOrange;
                ctx.lineWidth = 3;
                ctx.beginPath();
                ctx.moveTo(px, py);
                ctx.lineTo(gx + Math.cos(aim) * 0.35 * 88, gy + Math.sin(aim) * 0.35 * 88);
                ctx.stroke();
                ctx.fillStyle = PALETTE.ink;
                ctx.beginPath();
                ctx.arc(gx, gy, 4, 0, Math.PI * 2);
                ctx.fill();
              }}
            />
            {Math.round((aim * 180) / Math.PI)} deg
          </div>
        ))}
      </div>
    </div>
  );
}
