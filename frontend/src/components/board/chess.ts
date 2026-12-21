// Pure chess-board logic for the custom board: FEN parsing, view orientation, move-diff detection, check and click rules.
// Legality stays on the server; legal targets here only drive the highlights and which clicks send a move.
import { Chess, type Square } from "chess.js";

export type Color = "w" | "b";
export type PieceLetter = "P" | "N" | "B" | "R" | "Q" | "K";
/** Colour then letter, e.g. "wP" (the `data-piece` value). */
export type PieceCode = `${Color}${PieceLetter}`;
/** Occupied squares only, keyed by algebraic name ("e2"). */
export type Board = Record<string, PieceCode>;

const FILES = "abcdefgh";

export const other = (c: Color): Color => (c === "w" ? "b" : "w");

export function parseFen(fen: string): Board {
  const board: Board = {};
  fen.split(" ")[0].split("/").forEach((row, i) => {
    let file = 0;
    for (const ch of row) {
      if (ch >= "1" && ch <= "8") file += Number(ch);
      else if (file < 8) board[FILES[file++] + (8 - i)] = ((ch === ch.toUpperCase() ? "w" : "b") + ch.toUpperCase()) as PieceCode;
    }
  });
  return board;
}

/** Side to move; anything unreadable counts as white. */
export const turnOf = (fen: string): Color => (fen.split(" ")[1] === "b" ? "b" : "w");

/** The 64 square names in display order (row-major from the top-left); `view` is the colour at the bottom. */
export function displaySquares(view: Color): string[] {
  const out: string[] = [];
  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 8; col++) out.push(FILES[view === "w" ? col : 7 - col] + (view === "w" ? 8 - row : row + 1));
  }
  return out;
}

/** Display column and row (0 = top-left) of a square. */
export function displayPos(square: string, view: Color): { col: number; row: number } {
  const f = FILES.indexOf(square[0]);
  const r = Number(square[1]);
  return view === "w" ? { col: f, row: 8 - r } : { col: 7 - f, row: r - 1 };
}

/** a1 is dark; display (0, 0) is light in both orientations. */
export const isLightSquare = (square: string): boolean => (FILES.indexOf(square[0]) + Number(square[1])) % 2 === 0;

export interface Move {
  from: string;
  to: string;
  /** The piece that left `from`. */
  piece: PieceCode;
  /** What stands on `to` afterwards; differs from `piece` on promotion. */
  landed: PieceCode;
}

export interface MoveDiff {
  moves: Move[];
  captured: { square: string; piece: PieceCode }[];
}

const isPawn = (p: PieceCode): boolean => p[1] === "P";

/**
 * What changed between two positions, if it is exactly one move (normal, capture, en passant, castling,
 * promotion). Returns null for no change or anything that is not a single move (resync after a rejoin),
 * in which case the board just snaps.
 */
export function diffBoards(prev: Board, next: Board): MoveDiff | null {
  const squares = new Set([...Object.keys(prev), ...Object.keys(next)]);
  const removed = [...squares].filter((s) => prev[s] && prev[s] !== next[s]);
  const added = [...squares].filter((s) => next[s] && next[s] !== prev[s]);
  if (added.length === 0 || added.length > 2) return null;

  const left = [...removed];
  const take = (match: (s: string) => boolean): string | undefined => {
    const i = left.findIndex(match);
    return i < 0 ? undefined : left.splice(i, 1)[0];
  };
  const moves: Move[] = [];
  for (const to of added) {
    const from = take((s) => prev[s] === next[to]);
    if (from) moves.push({ from, to, piece: prev[from], landed: next[to] });
  }
  for (const to of added) {
    if (moves.some((m) => m.to === to)) continue;
    const from = take((s) => isPawn(prev[s]) && prev[s][0] === next[to][0] && !isPawn(next[to]));
    if (!from) return null;
    moves.push({ from, to, piece: prev[from], landed: next[to] });
  }

  const mover = moves[0].piece[0] as Color;
  if (moves.some((m) => m.piece[0] !== mover)) return null;
  if (moves.length === 2 && !moves.some((m) => m.piece[1] === "K")) return null;
  if (left.length > 1 || left.some((s) => prev[s][0] === mover)) return null;
  return { moves, captured: left.map((square) => ({ square, piece: prev[square] })) };
}

const KNIGHT_STEPS = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
const KING_STEPS = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
const STRAIGHT = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const DIAGONAL = [[1, 1], [1, -1], [-1, 1], [-1, -1]];

/** Is `target` attacked by any piece of colour `by`? Ignores pins (this is for check display, not legality). */
function attacked(board: Board, target: string, by: Color): boolean {
  const tf = FILES.indexOf(target[0]);
  const tr = Number(target[1]) - 1;
  const at = (f: number, r: number): PieceCode | undefined => (f < 0 || f > 7 || r < 0 || r > 7 ? undefined : board[FILES[f] + (r + 1)]);
  const dir = by === "w" ? 1 : -1;
  if ([-1, 1].some((df) => at(tf + df, tr - dir) === `${by}P`)) return true;
  if (KNIGHT_STEPS.some(([df, dr]) => at(tf + df, tr + dr) === `${by}N`)) return true;
  if (KING_STEPS.some(([df, dr]) => at(tf + df, tr + dr) === `${by}K`)) return true;
  const slides = (steps: number[][], hitters: string): boolean =>
    steps.some(([df, dr]) => {
      for (let f = tf + df, r = tr + dr; f >= 0 && f < 8 && r >= 0 && r < 8; f += df, r += dr) {
        const p = at(f, r);
        if (p) return p[0] === by && hitters.includes(p[1]);
      }
      return false;
    });
  return slides(STRAIGHT, "RQ") || slides(DIAGONAL, "BQ");
}

/** Square of the `color` king when it is attacked, else null. */
export function checkedKing(board: Board, color: Color): string | null {
  const king = Object.keys(board).find((s) => board[s] === `${color}K`);
  return king && attacked(board, king, other(color)) ? king : null;
}

/** Squares the piece on `square` can legally move to (side to move only); empty for anything unreadable. */
export function legalTargets(fen: string, square: string): string[] {
  try {
    const moves = new Chess(fen).moves({ square: square as Square, verbose: true });
    return [...new Set(moves.map((m) => m.to))];
  } catch {
    return [];
  }
}

export interface ClickInput {
  board: Board;
  turn: Color;
  playerColor: Color;
  selected: string | null;
  /** Legal targets of the selected piece. */
  targets: string[];
  square: string;
  gameOver: boolean;
}

export interface ClickResult {
  selected: string | null;
  move?: { from: string; to: string };
}

/**
 * Click-to-move: pick up an own piece on your turn, click a legal target to place it (sends the move),
 * click another own piece to switch, click anything else to put it back.
 */
export function clickSquare({ board, turn, playerColor, selected, targets, square, gameOver }: ClickInput): ClickResult {
  if (gameOver) return { selected };
  const mine = turn === playerColor && board[square]?.[0] === playerColor;
  if (selected === null) return { selected: mine ? square : null };
  if (targets.includes(square)) return { selected: null, move: { from: selected, to: square } };
  if (square === selected) return { selected: null };
  return { selected: mine ? square : null };
}
