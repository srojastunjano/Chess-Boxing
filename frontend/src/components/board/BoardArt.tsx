import { useId, useMemo } from "react";
import { boardArt, cornerArt } from "./paint";
import { displayPos, displaySquares, isLightSquare, type Color } from "./chess";

export interface BoardArtProps {
  /** Square edge in px. */
  sq: number;
  /** Colour at the bottom of the view. */
  view: Color;
  lastMove: string[];
  selected: string | null;
  /** Legal targets of the picked-up piece, lit in the mover's team colour. */
  targets: string[];
  team: "p1" | "p2";
  checkSquare: string | null;
}

/** Corner decoration: moss on white's (forest) corners a1 and h1, ash on black's (ember) corners a8 and h8. */
const CORNERS: { square: string; kind: "moss" | "ash" }[] = [
  { square: "a1", kind: "moss" },
  { square: "h1", kind: "moss" },
  { square: "a8", kind: "ash" },
  { square: "h8", kind: "ash" },
];

/** The painted squares, corner moss and ash, and the square highlights; pieces are drawn above it. */
export function BoardArt({ sq, view, lastMove, selected, targets, team, checkSquare }: BoardArtProps) {
  const id = useId();
  const art = useMemo(() => boardArt(sq), [sq]);
  const names = useMemo(() => displaySquares(view), [view]);
  const center = (s: string) => {
    const { col, row } = displayPos(s, view);
    return { cx: (col + 0.5) * sq, cy: (row + 0.5) * sq, x: col * sq, y: row * sq };
  };
  const shape = (s: string) => art[displayPos(s, view).row * 8 + displayPos(s, view).col];
  const edge = sq * 8;

  return (
    <svg className="cb-art" viewBox={`0 0 ${edge} ${edge}`} width={edge} height={edge} aria-hidden="true">
      <defs>
        <pattern id={`${id}-hatch`} width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="4" height="8" fill="var(--ink)" opacity="0.28" />
        </pattern>
        <radialGradient id={`${id}-glow`}>
          <stop offset="0" stopColor="var(--blight-ember-red)" stopOpacity="0.95" />
          <stop offset="1" stopColor="var(--blight-ember-red)" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width={edge} height={edge} fill="var(--board-dark)" />
      {names.map((name, i) => {
        const light = isLightSquare(name);
        return (
          <g key={name}>
            <path d={art[i].d} fill={light ? "var(--board-light)" : "var(--board-dark)"} stroke="var(--ink)" strokeOpacity="0.18" />
            {art[i].strokes.map((s, k) => (
              <path
                key={k}
                d={s.d}
                fill="none"
                strokeLinecap="round"
                strokeWidth={s.width}
                stroke={s.dark ? (light ? "var(--board-dark)" : "var(--ink)") : "var(--parchment)"}
                strokeOpacity={s.dark ? (light ? 0.2 : 0.16) : light ? 0.3 : 0.14}
              />
            ))}
          </g>
        );
      })}
      {CORNERS.map(({ square, kind }) => {
        const { col, row } = displayPos(square, view);
        const c = cornerArt(sq, kind);
        const sx = col === 0 ? 1 : -1;
        const sy = row === 0 ? 1 : -1;
        return (
          <g key={square} transform={`translate(${col === 0 ? 0 : edge} ${row === 0 ? 0 : edge}) scale(${sx} ${sy})`}>
            <path d={c.blob} fill={kind === "moss" ? "var(--earth-moss)" : "var(--blight-charred-gray)"} stroke="var(--ink)" strokeWidth="2" strokeLinejoin="round" />
            {c.bits.map(([x, y], i) =>
              kind === "moss" ? (
                <path
                  key={i}
                  d={`M${x - sq * 0.04} ${y + sq * 0.04}L${x} ${y - sq * 0.05}L${x + sq * 0.04} ${y + sq * 0.04}Z`}
                  fill="var(--earth-leaf-olive)"
                  stroke="var(--ink)"
                  strokeWidth="1.2"
                  strokeLinejoin="round"
                />
              ) : (
                <circle key={i} cx={x} cy={y} r={sq * 0.025} fill={i % 2 ? "var(--blight-molten-orange)" : "var(--blight-ember-red)"} />
              ),
            )}
          </g>
        );
      })}
      {lastMove.map((s) => (
        <g key={s}>
          <path d={shape(s).d} fill="var(--earth-hay-gold)" opacity="0.55" />
          <path d={shape(s).d} fill={`url(#${id}-hatch)`} />
        </g>
      ))}
      {targets.map((s) => (
        <path
          key={s}
          className="cb-target"
          d={shape(s).d}
          fill={`var(--team-${team}-highlight)`}
          fillOpacity="0.55"
          stroke={`var(--team-${team}-base)`}
          strokeWidth="3"
          strokeLinejoin="round"
        />
      ))}
      {checkSquare && <circle className="cb-glow" cx={center(checkSquare).cx} cy={center(checkSquare).cy} r={sq * 0.62} fill={`url(#${id}-glow)`} />}
      {selected && (
        <g>
          <path d={shape(selected).d} fill="none" stroke="var(--ink)" strokeWidth="5" strokeLinejoin="round" />
          <rect x={center(selected).x + 4} y={center(selected).y + 4} width={sq - 8} height={sq - 8} fill="none" stroke="var(--parchment)" strokeWidth="3" strokeDasharray="7 5" />
        </g>
      )}
    </svg>
  );
}
