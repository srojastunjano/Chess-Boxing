import { useEffect, useState } from "react";
import type { GameState, Phase } from "../../types/index";
import { ConnectionOverlay } from "./components/ConnectionOverlay";
import { ChessBoard } from "./components/ChessBoard";
import { GunGame } from "./components/GunGame";
import { HomeScreen } from "./components/HomeScreen";
import { HudStrip, type HudPlayer } from "./components/HudStrip";
import { PhaseBanner } from "./components/PhaseBanner";
import { VictoryScreen, type MatchStats, type WinReason } from "./components/VictoryScreen";
import { WaitingScreen } from "./components/WaitingScreen";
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
  const whiteToMove = chess.fen.split(" ")[1] !== "b";
  const hudPlayer = (idx: 0 | 1, label: string): HudPlayer => ({
    team: idx === 0 ? "p1" : "p2",
    tier: game?.players[idx]?.weaponTier ?? 0,
    kills: game?.players[idx]?.kills ?? 0,
    chessTimeMs: idx === 0 ? chess.whiteTime : chess.blackTime,
    isToMove: (idx === 0) === whiteToMove,
    label,
  });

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
      {screen === "waiting" && <WaitingScreen roomCode={roomCode} />}
      {screen === "game" && (
        <div className="game-layout">
          <HudStrip
            me={hudPlayer(myIdx, "You")}
            opponent={hudPlayer(myIdx === 0 ? 1 : 0, "Opponent")}
            phase={phase}
            timeRemaining={timeRemaining}
          />
          <div className="stage">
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
              game && (
                <GunGame
                  gunState={game.gunState}
                  coverHp={game.coverHp}
                  projectiles={game.projectiles}
                  playerColor={myIdx === 0 ? "p1" : "p2"}
                  socket={ws}
                />
              )
            )}
            <PhaseBanner phase={phase} />
          </div>
        </div>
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
