import { PALETTE, type TeamId } from "@chess-boxing/types/palette";
import type { Piece } from "@chess-boxing/types/weapons";
import { hitPose, hopPose, idlePose, restPose, withExpression, type Expression, type Pose } from "../../../art/pose";
import { PIECE_SPECS } from "../../../art/pieces";
import { Sprite, groundY, measure, useClock, type SpriteProps } from "../characters/helpers";
import { drawEyes, drawMotif, proposedTeam } from "../characters/proposal";
import "../characters/characters.css";

export const title = "Character sheet";

const PIECES: Piece[] = ["pawn", "knight", "bishop", "rook", "queen", "king"];
const TEAMS: TeamId[] = ["p1", "p2"];
const EXPRESSIONS: Expression[] = ["neutral", "wince", "grin", "sweat", "fumble"];
const TRIGGERS: Record<Expression, string> = {
  neutral: "idle, waiting",
  wince: "hit",
  grin: "kill, capture",
  sweat: "low HP, in check",
  fumble: "reload",
};
/** Loop lengths for the progress-based poses; Proposal, pose.ts only takes 0..1. */
const HOP_MS = 700;
const HIT_MS = 600;
const DEUTAN = "0.367 0.861 -0.228 0 0  0.280 0.673 0.047 0 0  -0.012 0.043 0.969 0 0  0 0 0 1 0";

const pct = (x: number) => `${Math.round(x * 100)}%`;

function Loop({ kind, piece = "pawn" }: { kind: "idle" | "hop" | "hit"; piece?: Piece }) {
  const t = useClock();
  const ms = kind === "hop" ? HOP_MS : HIT_MS;
  const p = (t % (ms + 500)) / ms; // 500 ms of rest between loops
  const pose = kind === "idle" ? idlePose(t) : kind === "hop" ? hopPose(p) : hitPose(p);
  return <Sprite piece={piece} team={PALETTE.team.p1} size={112} pose={pose} />;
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

const withMotif = (piece: Piece, team: TeamId): Partial<SpriteProps> =>
  piece === "pawn" || piece === "rook"
    ? { team: proposedTeam(team), extra: (ctx) => drawMotif(ctx, piece, team, 88) }
    : {};

function Views({ filter, label }: { filter?: string; label: string }) {
  const rows: { name: string; proposed: boolean }[] = [
    { name: "Current kit", proposed: false },
    { name: "Proposal", proposed: true },
  ];
  return (
    <figure className="tchar-view">
      <div style={filter ? { filter } : undefined}>
        {rows.map(({ name, proposed }) => (
          <div key={name} className="tchar-row">
            <span className="tchar-rowlabel">{name}</span>
            {(["pawn", "rook"] as const).flatMap((piece) =>
              TEAMS.map((team) => (
                <Sprite key={piece + team} piece={piece} size={88} team={PALETTE.team[team]} {...(proposed ? withMotif(piece, team) : {})} />
              )),
            )}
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

      <h3>(b) Silhouettes, 32 and 64 px (solid ink), with 32 px color for reference</h3>
      <div className="tchar-stage">
        {[32, 64].map((size) => (
          <div key={size} className="tchar-row">
            {PIECES.map((piece) => (
              <Sprite key={piece} piece={piece} team={PALETTE.team.p1} size={size} silhouette />
            ))}
          </div>
        ))}
        <div className="tchar-row">
          {PIECES.map((piece) => (
            <Sprite key={piece} piece={piece} team={PALETTE.team.p1} size={32} />
          ))}
        </div>
      </div>

      <h3>(c) Expressions: kit (first five) and Proposal (KO, dizzy)</h3>
      <div className="tchar-stage tchar-row">
        {EXPRESSIONS.map((x) => (
          <div key={x} className="tchar-cell">
            <Sprite piece="pawn" team={PALETTE.team.p1} size={SIZE} pose={withExpression(restPose(), x)} />
            {x}
            <br />
            {TRIGGERS[x]}
          </div>
        ))}
        {(["ko", "dizzy"] as const).map((k) => (
          <div key={k} className="tchar-cell">
            <Sprite piece="pawn" team={PALETTE.team.p1} size={SIZE} extra={(ctx) => drawEyes(ctx, "pawn", k, SIZE)} />
            {k} (proposal)
            <br />
            {k === "ko" ? "death, checkmate loser" : "stun, respawn"}
          </div>
        ))}
      </div>

      <h3>(d) Animation: idle, hop ({HOP_MS} ms), hit ({HIT_MS} ms), each looping with a 500 ms rest</h3>
      <div className="tchar-stage">
        <div className="tchar-row">
          {(["idle", "hop", "hit"] as const).map((kind) => (
            <div key={kind} className="tchar-cell">
              <Loop kind={kind} />
              {kind} {kind === "idle" ? "3200 ms loop" : `${kind === "hop" ? HOP_MS : HIT_MS} ms one-shot`}
            </div>
          ))}
        </div>
        <Film title="hop" frames={[0, 0.18, 0.3, 0.5, 0.78, 0.9, 1]} pose={hopPose} ms={HOP_MS} />
        <Film title="hit" frames={[0, 0.1, 0.3, 0.55, 1]} pose={hitPose} ms={HIT_MS} />
      </div>

      <h3>(e) Team-ID Proposal: pawn and rook, color / simulated deuteranopia / grayscale</h3>
      <p>Per view, top row is the current kit, bottom row the proposal: P1 pawn, P2 pawn, P1 rook, P2 rook.</p>
      <div className="tchar-views">
        <Views label="Color" />
        <Views filter="url(#tchar-deutan)" label="Deuteranopia (simulated)" />
        <Views filter="grayscale(1)" label="Grayscale" />
      </div>

      <h3>(f) Weapon hold Proposal: pivot at shoulder height, grip 0.28 size out along the aim</h3>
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
