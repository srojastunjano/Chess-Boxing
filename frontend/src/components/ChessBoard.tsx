import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties, MouseEvent, RefObject } from "react";
import { Panel } from "./ui/Panel";
import { BoardArt } from "./board/BoardArt";
import { GhostSprite, PieceSprite } from "./board/Sprites";
import { DROP_HIT_MS } from "./board/anim";
import { checkedKing, clickSquare, diffBoards, displayPos, displaySquares, legalTargets, parseFen, turnOf, type MoveDiff } from "./board/chess";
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

/** A placed piece with no answer from the server by then goes back to its square. */
const PLACE_TIMEOUT_MS = 2000;

const seedOf = (square: string): number => (square.charCodeAt(0) - 97) * 8 + Number(square[1]);

export function ChessBoard({ fen, whiteTime, blackTime, playerColor, onMove, gameStatus, error }: ChessBoardProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const sq = useSquareSize(rootRef);
  const frame = frameWidth(sq);
  const reduced = usePrefersReducedMotion();
  const [selected, setSelected] = useState<string | null>(null);
  // A piece put down on a target, held over it until the server answers with the new position or a rejection.
  const [placing, setPlacing] = useState<{ from: string; to: string } | null>(null);
  // The latest move, found by diffing each new position against the previous one; `placed` is our own placed piece.
  const [shown, setShown] = useState<{ fen: string; diff: MoveDiff | null; placed: string | null }>({ fen, diff: null, placed: null });
  if (shown.fen !== fen) {
    const next = diffBoards(parseFen(shown.fen), parseFen(fen));
    const placed = placing && next?.moves.some((m) => m.from === placing.from && m.to === placing.to) ? placing.to : null;
    setShown({ fen, diff: next, placed });
    setSelected(null);
    setPlacing(null);
  }
  const diff = shown.diff;
  // A rejected move puts the piece back on its square.
  useEffect(() => {
    if (error) setPlacing(null);
  }, [error]);
  // useWebSocket keeps only the latest message, so a rejection can be overwritten by a state frame; never hang on it.
  useEffect(() => {
    if (!placing) return;
    const id = setTimeout(() => setPlacing(null), PLACE_TIMEOUT_MS);
    return () => clearTimeout(id);
  }, [placing]);

  const board = useMemo(() => parseFen(fen), [fen]);
  const turn = turnOf(fen);
  const text = statusText(gameStatus);
  const checkSquare = checkedKing(board, turn);
  const targets = useMemo(() => (selected ? legalTargets(fen, selected) : []), [fen, selected]);
  // The piece in hand: picked up, or put down and waiting for the server.
  const held = selected ?? placing?.from ?? null;
  const handRef = useRef<HTMLDivElement>(null);
  const pointer = useRef({ x: 0, y: 0 });

  // Hop offsets for pieces that just arrived (origin minus destination, in squares); a placed piece drops instead.
  const hops = useMemo(() => {
    const out: Record<string, { dx: number; dy: number }> = {};
    for (const m of reduced ? [] : (diff?.moves ?? [])) {
      if (m.to === shown.placed) continue;
      const from = displayPos(m.from, playerColor);
      const to = displayPos(m.to, playerColor);
      out[m.to] = { dx: from.col - to.col, dy: from.row - to.row };
    }
    return out;
  }, [diff, playerColor, reduced, shown.placed]);
  const captor = diff && diff.captured.length > 0 ? diff.moves[0].to : null;
  const ghosts = reduced ? [] : (diff?.captured ?? []);
  // Castling highlights the king's squares.
  const lastMoved = diff && (diff.moves.find((m) => m.piece[1] === "K") ?? diff.moves[0]);
  const lastMove = lastMoved ? [lastMoved.from, lastMoved.to] : [];

  // Where the piece in hand hangs: centred under the cursor, a little below so the cursor holds its body.
  const handAt = (x: number, y: number) => `translate(${x - sq / 2}px, ${y - sq * 0.6}px)`;
  const handleMouseMove = (e: MouseEvent<HTMLDivElement>) => {
    // The hand is positioned inside the grid's border, so measure from there.
    const el = e.currentTarget;
    const r = el.getBoundingClientRect();
    pointer.current = { x: e.clientX - r.left - el.clientLeft, y: e.clientY - r.top - el.clientTop };
    if (selected && handRef.current) handRef.current.style.transform = handAt(pointer.current.x, pointer.current.y);
  };

  const handleClick = (e: MouseEvent<HTMLDivElement>) => {
    if (placing) return;
    handleMouseMove(e);
    const square = (e.target as HTMLElement).closest<HTMLElement>("[data-square]")?.dataset.square;
    if (!square) return;
    const result = clickSquare({ board, turn, playerColor, selected, targets, square, gameOver: text !== null });
    setSelected(result.selected);
    if (result.move) {
      setPlacing(result.move);
      onMove(result.move.from, result.move.to);
    }
  };

  const placeAt = placing && displayPos(placing.to, playerColor);
  const handTransform = placeAt ? `translate(${placeAt.col * sq}px, ${placeAt.row * sq}px)` : handAt(pointer.current.x, pointer.current.y);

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
        <div
          className={`cb-grid${held ? " cb-grid--carrying" : ""}`}
          style={{ width: sq * 8, height: sq * 8 }}
          onClick={handleClick}
          onMouseMove={handleMouseMove}
        >
          <BoardArt
            sq={sq}
            view={playerColor}
            lastMove={lastMove}
            selected={selected}
            targets={targets}
            team={playerColor === "w" ? "p1" : "p2"}
            checkSquare={checkSquare}
          />
          {displaySquares(playerColor).map((name, i) => {
            const code = name === held ? undefined : board[name];
            const ghost = ghosts.find((g) => g.square === name);
            const hop = hops[name];
            const drop = !reduced && name === shown.placed;
            return (
              <div
                key={name}
                className={`cb-sq${hop || drop || ghost ? " cb-sq--anim" : ""}`}
                data-square={name}
                style={{ left: (i % 8) * sq, top: Math.floor(i / 8) * sq, width: sq, height: sq }}
              >
                {ghost && <GhostSprite code={ghost.piece} sq={sq} hitMs={captor === shown.placed ? DROP_HIT_MS : undefined} />}
                {code && (
                  <PieceSprite
                    key={hop || drop ? `${code}-arrived` : code}
                    code={code}
                    sq={sq}
                    seed={seedOf(name)}
                    hop={hop}
                    drop={drop}
                    victor={name === captor}
                    checked={name === checkSquare}
                    idle={!reduced && text === null && code[0] === turn}
                    motion={!reduced}
                  />
                )}
              </div>
            );
          })}
          {held && board[held] && (
            <div ref={handRef} className="cb-hand" style={{ width: sq, height: sq, transform: handTransform }}>
              <PieceSprite code={board[held]} sq={sq} seed={seedOf(held)} victor={false} checked={false} carried idle={false} motion={!reduced} />
            </div>
          )}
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
