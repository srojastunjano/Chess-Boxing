import { useEffect, useRef, useState } from "react";
import { Engine } from "excalibur";
import {
  ARENA_HEIGHT,
  ARENA_WIDTH,
  BG_COLOR,
  buildArena,
  PLAYER_RADIUS,
  type PlayerGunState,
  type Vec2,
} from "../game/arena";
import { aimVector, reconcilePosition, tracerEnd } from "../game/input";
import { useGunInput, type GunInputSocket } from "../hooks/useGunInput";

export interface GunGameProps {
  /** Latest authoritative state from the server. */
  gunState: { p1: PlayerGunState; p2: PlayerGunState };
  playerColor: "p1" | "p2";
  /** Sends move/shot messages to the backend. */
  socket: GunInputSocket;
}

const TRACER_MS = 100;
const OPPONENT_SMOOTHING_MS = 50; // time constant for easing the opponent towards the server position

interface Tracer {
  from: Vec2;
  to: Vec2;
}

export function GunGame({ gunState, playerColor, socket }: GunGameProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [tracer, setTracer] = useState<Tracer | null>(null);
  const tracerTimer = useRef<number>(0);
  const input = useGunInput({
    socket,
    playerColor,
    arena: { width: ARENA_WIDTH, height: ARENA_HEIGHT },
  });
  const { positionRef, reconcile } = input;

  // The engine is created once per mount; it reads the latest server state from this ref.
  const stateRef = useRef(gunState);
  stateRef.current = gunState;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const engine = new Engine({
      canvasElement: canvas,
      width: ARENA_WIDTH,
      height: ARENA_HEIGHT,
      backgroundColor: BG_COLOR,
    });
    const actors = buildArena(engine);
    const mine = playerColor === "p1" ? actors.p1 : actors.p2;
    const theirs = playerColor === "p1" ? actors.p2 : actors.p1;
    const opponentColor = playerColor === "p1" ? "p2" : "p1";
    let wasMineAlive = true;
    let wasTheirsAlive = true;

    engine.on("preupdate", (evt) => {
      const me = stateRef.current[playerColor];
      mine.graphics.isVisible = me.alive;
      if (me.alive) {
        // After a respawn snap to the server; otherwise snap on large error or nudge on small.
        reconcile(
          wasMineAlive ? reconcilePosition(positionRef.current, me.position) : me.position,
        );
        mine.pos.setTo(positionRef.current.x, positionRef.current.y);
      }
      wasMineAlive = me.alive;

      const opp = stateRef.current[opponentColor];
      theirs.graphics.isVisible = opp.alive;
      if (opp.alive) {
        const k = wasTheirsAlive ? 1 - Math.exp(-evt.elapsed / OPPONENT_SMOOTHING_MS) : 1;
        theirs.pos.setTo(
          theirs.pos.x + (opp.position.x - theirs.pos.x) * k,
          theirs.pos.y + (opp.position.y - theirs.pos.y) * k,
        );
      }
      wasTheirsAlive = opp.alive;
    });
    void engine.start();
    return () => engine.dispose();
  }, [playerColor, positionRef, reconcile]);

  useEffect(() => () => window.clearTimeout(tracerTimer.current), []);

  const me = gunState[playerColor];

  const shoot = () => {
    if (!me.alive) return;
    const from = { ...positionRef.current };
    setTracer({ from, to: tracerEnd(from, aimVector(from, input.crosshair)) });
    window.clearTimeout(tracerTimer.current);
    tracerTimer.current = window.setTimeout(() => setTracer(null), TRACER_MS);
    input.onShoot();
  };

  return (
    <div
      style={{ position: "relative", width: ARENA_WIDTH, height: ARENA_HEIGHT, cursor: "none" }}
      onMouseMove={input.onMouseMove}
      onClick={shoot}
    >
      <canvas ref={canvasRef} width={ARENA_WIDTH} height={ARENA_HEIGHT} />
      {tracer && (
        <svg
          width={ARENA_WIDTH}
          height={ARENA_HEIGHT}
          style={{ position: "absolute", left: 0, top: 0, pointerEvents: "none" }}
        >
          <line
            x1={tracer.from.x}
            y1={tracer.from.y}
            x2={tracer.to.x}
            y2={tracer.to.y}
            stroke="#ffd84a"
            strokeWidth={3}
          />
        </svg>
      )}
      <div
        style={{
          position: "absolute",
          left: input.crosshair.x - PLAYER_RADIUS / 2,
          top: input.crosshair.y - PLAYER_RADIUS / 2,
          width: PLAYER_RADIUS,
          height: PLAYER_RADIUS,
          border: "2px solid #d94141",
          borderRadius: "50%",
          boxSizing: "border-box",
          pointerEvents: "none",
        }}
      />
      <div
        style={{
          position: "absolute",
          top: 8,
          left: 8,
          padding: "4px 8px",
          background: "rgba(0,0,0,0.6)",
          color: "#fff",
          font: "14px monospace",
          pointerEvents: "none",
        }}
      >
        Weapon tier: {me.weaponTier} | Kills: {me.killCount}
        {me.alive ? "" : " | DEAD"}
      </div>
    </div>
  );
}
