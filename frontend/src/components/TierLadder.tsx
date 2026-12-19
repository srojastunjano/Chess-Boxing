import { WEAPONS, type Piece } from "@chess-boxing/types/weapons";
import type { TeamId } from "@chess-boxing/types/palette";
import { ladderCell } from "./hud/helpers";
import "./hud/hud.css";

export interface TierLadderProps {
  /** One entry per player, you first: whose tier, and which one (0-15). */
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

/**
 * 16 slots grouped by piece. Under each slot every player has a tick: filled in their team color once reached,
 * a circle (first player, you) or diamond (second player) on the current tier, so shape and not hue says who is who.
 * Your next tier gets a halo on its glyph tile.
 */
export function TierLadder({ tiers }: TierLadderProps) {
  const [me, opp] = tiers;
  const label = tiers.map((t) => t.tier + 1).join(" versus ");
  return (
    <div className="ladder" role="img" aria-label={`Tier ${label} of ${WEAPONS.length}`}>
      {GROUPS.map((g) => (
        <div className="ladder-group" key={g.tiers[0]}>
          {g.tiers.map((tier) => (
            <div
              className={`ladder-slot${g.piece === "king" ? " ladder-slot--king" : ""}${me && me.tier + 1 === tier ? " ladder-slot--next" : ""}`}
              key={tier}
              title={WEAPONS[tier].name}
            >
              <span className="ladder-glyph">{PIECE_GLYPH[g.piece]}</span>
              <span className="ladder-ticks">
                {[me, opp].map((p, i) =>
                  p ? (
                    <i
                      key={i}
                      className={`ladder-tick ladder-tick--${ladderCell(p.tier, tier)} ladder-tick--${p.team} ladder-tick--${i === 0 ? "circle" : "diamond"}`}
                    />
                  ) : null,
                )}
              </span>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
