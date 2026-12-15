import { WEAPONS, type Piece } from "@chess-boxing/types/weapons";
import type { TeamId } from "@chess-boxing/types/palette";

export interface TierLadderProps {
  /** One entry per player: whose tier, and which one (0-15). */
  tiers: { team: TeamId; tier: number }[];
}

/** Text-style (not emoji) chess glyphs; U+FE0E forces text presentation. */
export const PIECE_GLYPH: Record<Piece, string> = {
  pawn: "♟︎",
  knight: "♞︎",
  bishop: "♝︎",
  rook: "♜︎",
  queen: "♛︎",
  king: "♚︎",
};

/** Consecutive tiers sharing a piece, derived from the weapons table. */
const GROUPS: { piece: Piece; tiers: number[] }[] = [];
WEAPONS.forEach((w, tier) => {
  const last = GROUPS[GROUPS.length - 1];
  if (last && last.piece === w.piece) last.tiers.push(tier);
  else GROUPS.push({ piece: w.piece, tiers: [tier] });
});

/** 16 slots grouped by piece; each player's current tier is marked in their team color. */
export function TierLadder({ tiers }: TierLadderProps) {
  return (
    <div className="ladder">
      {GROUPS.map((g) => (
        <div className="ladder-group" key={g.tiers[0]}>
          {g.tiers.map((tier) => (
            <div
              className={`ladder-slot${g.piece === "king" ? " ladder-slot--king" : ""}`}
              key={tier}
              title={WEAPONS[tier].name}
            >
              <span className="ladder-glyph">{PIECE_GLYPH[g.piece]}</span>
              <span className="ladder-markers">
                {tiers
                  .filter((t) => t.tier === tier)
                  .map((t) => (
                    <span className={`marker marker--${t.team}`} key={t.team} />
                  ))}
              </span>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
