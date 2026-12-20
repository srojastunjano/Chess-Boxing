import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties, MouseEvent, RefObject } from "react";
import { Panel } from "./ui/Panel";
import { BoardArt } from "./board/BoardArt";
import { GhostSprite, PieceSprite } from "./board/Sprites";
import { checkedKing, clickSquare, diffBoards, displayPos, displaySquares, parseFen, turnOf, type MoveDiff } from "./board/chess";
import { frameWidth, squareSize } from "./board/paint";
import "./board/board.css";

export interface ChessBoardProps {
  fen: string;
  whiteTime: number;
  blackTime: number;
  playerColor: "w" | "b";
  onMove: (from: string, to: string) => void;
  gameStatus?: string;
  /** Message from a rejected move (e.g. from useChessGame().error). Defaults to nothing. */
  error?: string | null;
}

export function formatTime(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

const STATUS_TEXT: Record<string, string> = {
  checkmate: "Checkmate!",
  timeout: "Timeout",
  stalemate: "Stalemate",
  draw: "Draw",
};

function statusText(status?: string): string | null {
  if (!status || status === "active") return null;
  return STATUS_TEXT[status] ?? status;
}

/** Fits the board under the HUD (`--hud-height`, inherited from the page) and re-fits on resize. */
function useSquareSize(ref: RefObject<HTMLElement | null>): number {
  const [sq, setSq] = useState(68);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      const hud = parseFloat(getComputedStyle(el).getPropertyValue("--hud-height")) || 0;
      setSq(squareSize(window.innerWidth, window.innerHeight, hud));
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [ref]);
  return sq;
}

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(query.matches);
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  return reduced;
}

const seedOf = (square: string): number => (square.charCodeAt(0) - 97) * 8 + Number(square[1]);

export function ChessBoard({ fen, whiteTime, blackTime, playerColor, onMove, gameStatus, error }: ChessBoardProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const sq = useSquareSize(rootRef);
  const frame = frameWidth(sq);
  const reduced = usePrefersReducedMotion();
  const [selected, setSelected] = useState<string | null>(null);
  // The latest move, found by diffing each new position against the previous one.
  const [shown, setShown] = useState<{ fen: string; diff: MoveDiff | null }>({ fen, diff: null });
  if (shown.fen !== fen) {
    setShown({ fen, diff: diffBoards(parseFen(shown.fen), parseFen(fen)) });
    setSelected(null);
  }
  const diff = shown.diff;

  const board = useMemo(() => parseFen(fen), [fen]);
  const turn = turnOf(fen);
  const text = statusText(gameStatus);
  const checkSquare = checkedKing(board, turn);

  // Hop offsets for pieces that just arrived (origin minus destination, in squares).
  const hops = useMemo(() => {
    const out: Record<string, { dx: number; dy: number }> = {};
    for (const m of reduced ? [] : (diff?.moves ?? [])) {
      const from = displayPos(m.from, playerColor);
      const to = displayPos(m.to, playerColor);
      out[m.to] = { dx: from.col - to.col, dy: from.row - to.row };
    }
    return out;
  }, [diff, playerColor, reduced]);
  const captor = diff && diff.captured.length > 0 ? diff.moves[0].to : null;
  const ghosts = reduced ? [] : (diff?.captured ?? []);
  // Castling highlights the king's squares.
  const lastMoved = diff && (diff.moves.find((m) => m.piece[1] === "K") ?? diff.moves[0]);
  const lastMove = lastMoved ? [lastMoved.from, lastMoved.to] : [];

  const handleClick = (e: MouseEvent<HTMLDivElement>) => {
    const square = (e.target as HTMLElement).closest<HTMLElement>("[data-square]")?.dataset.square;
    if (!square) return;
    const result = clickSquare({ board, turn, playerColor, selected, square, gameOver: text !== null });
    setSelected(result.selected);
    if (result.move) onMove(result.move.from, result.move.to);
  };

  const top = playerColor === "w" ? "b" : "w";
  const clock = (c: "w" | "b") => (
    <div className={`cb-clock${turn === c ? " cb-clock--turn" : ""}`}>
      {c === "w" ? "White" : "Black"}: {formatTime(c === "w" ? whiteTime : blackTime)}
    </div>
  );
  const coordStyle = { fontSize: Math.min(14, Math.round(frame * 0.55)) };
  const files = playerColor === "w" ? "abcdefgh" : "hgfedcba";
  const ranks = playerColor === "w" ? "87654321" : "12345678";
  const status = text ?? (checkSquare ? "Check!" : null);

  return (
    <div ref={rootRef} className="cb" style={{ "--sq": `${sq}px`, "--frame": `${frame}px` } as CSSProperties}>
      {clock(top)}
      <Panel variant="wood" className="cb-frame">
        <div className="cb-grid" style={{ width: sq * 8, height: sq * 8 }} onClick={handleClick}>
          <BoardArt sq={sq} view={playerColor} lastMove={lastMove} selected={selected} checkSquare={checkSquare} />
          {displaySquares(playerColor).map((name, i) => {
            const code = board[name];
            const ghost = ghosts.find((g) => g.square === name);
            const hop = hops[name];
            return (
              <div
                key={name}
                className={`cb-sq${hop || ghost ? " cb-sq--anim" : ""}`}
                data-square={name}
                style={{ left: (i % 8) * sq, top: Math.floor(i / 8) * sq, width: sq, height: sq }}
              >
                {ghost && <GhostSprite code={ghost.piece} sq={sq} />}
                {code && (
                  <PieceSprite
                    key={hop ? `${code}-arrived` : code}
                    code={code}
                    sq={sq}
                    seed={seedOf(name)}
                    hop={hop}
                    victor={name === captor}
                    checked={name === checkSquare}
                    lifted={name === selected}
                    idle={!reduced && text === null && code[0] === turn}
                    motion={!reduced}
                  />
                )}
              </div>
            );
          })}
        </div>
        {[...files].map((f, i) => (
          <span key={f} className="cb-coord" style={{ ...coordStyle, left: frame + 3 + (i + 0.5) * sq - 4, bottom: Math.max(2, (frame - coordStyle.fontSize) / 2 - 2) }}>
            {f}
          </span>
        ))}
        {[...ranks].map((r, i) => (
          <span key={r} className="cb-coord" style={{ ...coordStyle, left: Math.max(2, (frame - 8) / 2 - 2), top: frame + 3 + (i + 0.5) * sq - coordStyle.fontSize / 2 }}>
            {r}
          </span>
        ))}
      </Panel>
      {clock(playerColor)}
      <div className="cb-msg">
        {selected && <div>Selected: {selected}</div>}
        {status && (
          <div role="status" className="cb-note cb-note--status" style={{ fontWeight: "bold" }}>
            {status}
          </div>
        )}
        {error && (
          <div role="alert" className="cb-note cb-note--error">
            {error}
          </div>
        )}
      </div>
    </div>
  );
}
