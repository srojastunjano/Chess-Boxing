import { useEffect, useRef, useState } from "react";
import type { MouseEvent } from "react";
import "@chrisoakman/chessboardjs/dist/chessboard-1.0.0.min.css";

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

/** Minimal typing for the chessboard.js instance (bundled types are incomplete). */
interface Board {
  position(fen: string, useAnimation?: boolean): void;
  orientation(side: "white" | "black"): void;
  resize(): void;
  destroy(): void;
}
type BoardFactory = (el: HTMLElement, config: Record<string, unknown>) => Board;

const PIECE_URL = "https://chessboardjs.com/img/chesspieces/wikipedia/{piece}.png";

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

export function ChessBoard({ fen, whiteTime, blackTime, playerColor, onMove, gameStatus, error }: ChessBoardProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const boardRef = useRef<Board | null>(null);
  const fenRef = useRef(fen);
  const colorRef = useRef(playerColor);
  fenRef.current = fen;
  colorRef.current = playerColor;
  const [selected, setSelected] = useState<string | null>(null);

  // Create the board once; chessboard.js needs window.jQuery before it loads, so import dynamically.
  useEffect(() => {
    let cancelled = false;
    const el = containerRef.current;
    if (!el) return;
    void (async () => {
      const jq = (await import("jquery")).default;
      (window as unknown as { jQuery: unknown; $: unknown }).jQuery = jq;
      (window as unknown as { $: unknown }).$ = jq;
      // @ts-expect-error chessboard.js ships no type declarations; it registers window.Chessboard.
      await import("@chrisoakman/chessboardjs/dist/chessboard-1.0.0.min.js");
      if (cancelled) return;
      const factory = (window as unknown as { Chessboard: BoardFactory }).Chessboard;
      boardRef.current = factory(el, {
        position: fenRef.current,
        orientation: colorRef.current === "w" ? "white" : "black",
        draggable: false,
        pieceTheme: PIECE_URL,
      });
    })();
    return () => {
      cancelled = true;
      boardRef.current?.destroy();
      boardRef.current = null;
    };
  }, []);

  useEffect(() => {
    boardRef.current?.position(fen);
    setSelected(null);
  }, [fen]);

  useEffect(() => {
    boardRef.current?.orientation(playerColor === "w" ? "white" : "black");
  }, [playerColor]);

  const handleClick = (e: MouseEvent<HTMLDivElement>) => {
    const sq = (e.target as HTMLElement).closest<HTMLElement>("[data-square]")?.dataset.square;
    if (!sq) return;
    const turn = fenRef.current.split(" ")[1];
    const over = statusText(gameStatus) !== null;
    if (over) return;
    if (selected === null) {
      // Only select a piece belonging to the player, on their turn.
      const piece = (e.target as HTMLElement).closest("[data-piece]")?.getAttribute("data-piece");
      if (turn === playerColor && piece?.startsWith(playerColor)) setSelected(sq);
    } else if (sq === selected) {
      setSelected(null);
    } else {
      onMove(selected, sq);
      setSelected(null);
    }
  };

  const text = statusText(gameStatus);
  const turn = fen.split(" ")[1];
  const top = playerColor === "w" ? "b" : "w";
  const clock = (c: "w" | "b") => (
    <div style={{ fontFamily: "monospace", fontWeight: turn === c ? "bold" : "normal" }}>
      {c === "w" ? "White" : "Black"}: {formatTime(c === "w" ? whiteTime : blackTime)}
    </div>
  );

  return (
    <div style={{ width: 400 }}>
      {clock(top)}
      <div ref={containerRef} onClick={handleClick} />
      {clock(playerColor)}
      {selected && <div>Selected: {selected}</div>}
      {text && <div role="status" style={{ fontWeight: "bold" }}>{text}</div>}
      {error && <div role="alert" style={{ color: "crimson" }}>{error === "Invalid move" ? error : `Invalid move: ${error}`}</div>}
    </div>
  );
}
