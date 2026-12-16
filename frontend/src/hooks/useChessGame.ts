import { useCallback, useEffect, useRef, useState } from "react";
import type { ChessMovePayload, Message } from "../../../types/index";
import type { UseWebSocket } from "./useWebSocket";

const START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
const INITIAL_TIME_MS = 15 * 60 * 1000;

export type ChessColor = "w" | "b";
export type ChessStatus = "active" | "checkmate" | "stalemate" | "draw" | "timeout";

/** Server -> client chess state payload. Times are in milliseconds. */
export interface ChessStatePayload {
  fen: string;
  whiteTime: number;
  blackTime: number;
  status?: ChessStatus;
  playerColor?: ChessColor;
}

export interface UseChessGameArgs {
  socket: Pick<UseWebSocket, "send" | "lastMessage">;
  roomCode: string;
}

export interface UseChessGame {
  fen: string;
  whiteTime: number;
  blackTime: number;
  playerColor: ChessColor;
  status: ChessStatus;
  makeMove: (from: string, to: string) => void;
  error: string | null;
}

const STATUSES: readonly string[] = ["active", "checkmate", "stalemate", "draw", "timeout"];

function isChessState(p: unknown): p is ChessStatePayload {
  if (typeof p !== "object" || p === null) return false;
  const o = p as Record<string, unknown>;
  return typeof o.fen === "string" && typeof o.whiteTime === "number" && typeof o.blackTime === "number";
}

function errorText(p: unknown): string {
  if (typeof p === "string") return p;
  const o = (p ?? {}) as { error?: unknown; message?: unknown };
  if (typeof o.error === "string") return o.error;
  if (typeof o.message === "string") return o.message;
  return "Invalid move";
}

/**
 * Tracks chess state from server messages ('chess_state' / 'state' with a ChessStatePayload,
 * 'move_rejected' with a string, {error} or {message}) and sends moves as {type:'chessMove', payload:{from,to}}.
 */
export function useChessGame({ socket, roomCode }: UseChessGameArgs): UseChessGame {
  const { send, lastMessage } = socket;
  const [fen, setFen] = useState(START_FEN);
  const [whiteTime, setWhiteTime] = useState(INITIAL_TIME_MS);
  const [blackTime, setBlackTime] = useState(INITIAL_TIME_MS);
  const [playerColor, setPlayerColor] = useState<ChessColor>("w");
  const [status, setStatus] = useState<ChessStatus>("active");
  const [error, setError] = useState<string | null>(null);
  const lastApplied = useRef<ChessStatePayload | null>(null);

  // Reset when joining a different room.
  useEffect(() => {
    setFen(START_FEN);
    setWhiteTime(INITIAL_TIME_MS);
    setBlackTime(INITIAL_TIME_MS);
    setStatus("active");
    setError(null);
    lastApplied.current = null;
  }, [roomCode]);

  useEffect(() => {
    if (!lastMessage) return;
    const { type, payload } = lastMessage;
    if (type === "chess_state" || type === "state") {
      if (!isChessState(payload)) return;
      // Gun-phase frames arrive ~55 Hz with unchanged chess fields; re-setting state on each trips React's update-depth limit.
      const last = lastApplied.current;
      if (
        last &&
        last.fen === payload.fen &&
        last.whiteTime === payload.whiteTime &&
        last.blackTime === payload.blackTime &&
        last.status === payload.status &&
        last.playerColor === payload.playerColor
      )
        return;
      lastApplied.current = payload;
      setFen(payload.fen);
      setWhiteTime(payload.whiteTime);
      setBlackTime(payload.blackTime);
      if (payload.status && STATUSES.includes(payload.status)) setStatus(payload.status);
      if (payload.playerColor === "w" || payload.playerColor === "b") setPlayerColor(payload.playerColor);
    } else if (type === "move_rejected") {
      setError(errorText(payload));
    }
  }, [lastMessage]);

  // A rejected move's reason stays visible until the board changes (state arrives continuously).
  useEffect(() => setError(null), [fen]);

  const makeMove = useCallback(
    (from: string, to: string) => {
      setError(null);
      const msg: Message<"chessMove", ChessMovePayload> = { type: "chessMove", payload: { from, to } };
      if (!send(msg)) setError("Not connected");
    },
    [send],
  );

  return { fen, whiteTime, blackTime, playerColor, status, makeMove, error };
}
