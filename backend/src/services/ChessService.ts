import { Chess } from "chess.js";

export const INITIAL_TIME_MS = 15 * 60 * 1000;
export const INCREMENT_MS = 10 * 1000;

export type GameStatus = "active" | "checkmate" | "stalemate" | "draw";

export function initializeGame(): { fen: string; whiteTime: number; blackTime: number } {
  return { fen: new Chess().fen(), whiteTime: INITIAL_TIME_MS, blackTime: INITIAL_TIME_MS };
}

/** Validates a move against a FEN. Pawn promotions default to queen. */
export function validateMove(
  fen: string,
  from: string,
  to: string,
): { legal: boolean; newFen?: string; error?: string } {
  try {
    const chess = new Chess(fen);
    chess.move({ from, to, promotion: "q" });
    return { legal: true, newFen: chess.fen() };
  } catch (e) {
    return { legal: false, error: e instanceof Error ? e.message : String(e) };
  }
}

export function checkGameStatus(fen: string): GameStatus {
  const chess = new Chess(fen);
  if (chess.isCheckmate()) return "checkmate";
  if (chess.isStalemate()) return "stalemate";
  if (chess.isDraw()) return "draw";
  return "active";
}
