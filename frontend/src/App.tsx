import { useEffect, useState } from "react";
import type { GameState, Phase } from "../../types/index";
import { ConnectionOverlay } from "./components/ConnectionOverlay";
import { ChessBoard } from "./components/ChessBoard";
import { GunGame } from "./components/GunGame";
import { HomeScreen } from "./components/HomeScreen";
import { PhaseDisplay } from "./components/PhaseDisplay";
import { VictoryScreen, type MatchStats, type WinReason } from "./components/VictoryScreen";
import { PLAYER_MAX_HP, WEAPONS } from "@chess-boxing/types/weapons";
import { P1_SPAWN, P2_SPAWN, type PlayerGunState } from "./game/arena";
import { useChessGame } from "./hooks/useChessGame";
import { useWebSocket } from "./hooks/useWebSocket";

type Screen = "home" | "waiting" | "game" | "victory";
interface MatchEnd {
  winner: string | null;
  reason: WinReason;
  stats: MatchStats;
}

const newRoomCode = (): string => Math.random().toString(36).slice(2, 8).padEnd(6, "0").toUpperCase();

export function App() {
  const [screen, setScreen] = useState<Screen>("home");
  const [roomCode, setRoomCode] = useState("");
  const [game, setGame] = useState<GameState | null>(null);
  const [phase, setPhase] = useState<Phase>("chess");
  const [phaseEndsAt, setPhaseEndsAt] = useState(0);
  const [timeRemaining, setTimeRemaining] = useState(0);
  const [matchEnd, setMatchEnd] = useState<MatchEnd | null>(null);
  const [suggestedCode, setSuggestedCode] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);

  const ws = useWebSocket((m) => {
    if (m.type === "state") {
      const state = m.payload as GameState;
      setGame(state);
      setPhase(state.phase);
      setScreen("game");
    } else if (m.type === "phaseChange") {
      const p = m.payload as { phase: Phase; timeRemaining: number };
      setPhase(p.phase);
      setPhaseEndsAt(Date.now() + p.timeRemaining);
      setTimeRemaining(p.timeRemaining);
    } else if (m.type === "matchEnd") {
      setMatchEnd(m.payload as MatchEnd);
      setScreen("victory");
    } else if (m.type === "rejoinFailed") {
      if (screen === "waiting") join(roomCode);
      else {
        resetToHome(null);
        setServerError((m.payload as { message: string }).message);
      }
    } else if (m.type === "error") {
      const p = m.payload as { message?: string } | string;
      setServerError(typeof p === "string" ? p : (p.message ?? "Server error"));
      setScreen((s) => (s === "waiting" ? "home" : s));
    }
  });

  const chess = useChessGame({ socket: ws, roomCode });

  // Count the phase timer down locally every 100ms from the server-provided deadline.
  useEffect(() => {
    if (phaseEndsAt === 0) return;
    const id = setInterval(() => setTimeRemaining(Math.max(0, phaseEndsAt - Date.now())), 100);
    return () => clearInterval(id);
  }, [phaseEndsAt]);

  // The server's `joined` identity is not used yet: white = players[0] = p1, black = players[1] = p2.
  const myIdx = chess.playerColor === "w" ? 0 : 1;
  const opponent = game?.players[1 - myIdx];
  const opponentChessTimeMs = chess.playerColor === "w" ? chess.blackTime : chess.whiteTime;

  const gunPlayer = (i: 0 | 1): PlayerGunState => ({
    position: i === 0 ? P1_SPAWN : P2_SPAWN,
    weaponTier: game?.players[i].weaponTier ?? 0,
    killCount: game?.players[i].kills ?? 0,
    alive: true,
    hp: PLAYER_MAX_HP,
    ammo: WEAPONS[game?.players[i].weaponTier ?? 0]!.magazine,
    reloading: false,
  });
  const gunState = { p1: gunPlayer(0), p2: gunPlayer(1) };

  const join = (code: string) => {
    setServerError(null);
    if (ws.send({ type: "join", payload: { roomCode: code } })) {
      setRoomCode(code);
      setScreen("waiting");
    }
  };

  const resetToHome = (code: string | null) => {
    setSuggestedCode(code);
    setServerError(null);
    setMatchEnd(null);
    setGame(null);
    setRoomCode("");
    setPhase("chess");
    setPhaseEndsAt(0);
    setTimeRemaining(0);
    setScreen("home");
  };

  return (
    <main>
      <ConnectionOverlay ws={ws} />
      {ws.status === "connecting" && <p>Connecting...</p>}
      {serverError && <p role="alert">{serverError}</p>}
      {screen === "home" && suggestedCode && <p>New room code: {suggestedCode}</p>}
      {screen === "home" && <HomeScreen disabled={ws.status !== "connected"} onJoin={join} />}
      {screen === "waiting" && <p>Waiting for opponent... (room {roomCode})</p>}
      {screen === "game" && (
        <>
          <PhaseDisplay
            phase={phase}
            timeRemaining={timeRemaining}
            opponentChessTimeMs={opponentChessTimeMs}
            opponentWeaponTier={opponent?.weaponTier ?? 0}
            opponentKills={opponent?.kills ?? 0}
          />
          {phase === "chess" ? (
            <ChessBoard
              fen={chess.fen}
              whiteTime={chess.whiteTime}
              blackTime={chess.blackTime}
              playerColor={chess.playerColor}
              onMove={chess.makeMove}
              gameStatus={chess.status}
              error={chess.error}
            />
          ) : (
            <GunGame gunState={gunState} playerColor={myIdx === 0 ? "p1" : "p2"} socket={ws} />
          )}
        </>
      )}
      {screen === "victory" && matchEnd && (
        <VictoryScreen
          winner={matchEnd.winner}
          reason={matchEnd.reason}
          stats={matchEnd.stats}
          onRematch={() => resetToHome(newRoomCode())}
          onReturn={() => resetToHome(null)}
        />
      )}
    </main>
  );
}
