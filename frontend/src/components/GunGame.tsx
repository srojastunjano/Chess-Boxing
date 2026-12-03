import { useEffect, useRef } from "react";
import { Engine } from "excalibur";
import {
  ARENA_HEIGHT,
  ARENA_WIDTH,
  BG_COLOR,
  buildArena,
  P1_SPAWN,
  P2_SPAWN,
  PLAYER_RADIUS,
  type PlayerGunState,
} from "../game/arena";
import { useGunInput, type GunInputSocket } from "../hooks/useGunInput";

export interface GunGameProps {
  gunState: { p1: PlayerGunState; p2: PlayerGunState };
  playerColor: "p1" | "p2";
  /** Sends move/shot messages to the backend. */
  socket: GunInputSocket;
  /** Reserved for backend state updates. */
  onStateUpdate?: (update: unknown) => void;
}

export function GunGame({ gunState, playerColor, socket }: GunGameProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const input = useGunInput({
    socket,
    playerColor,
    arena: { width: ARENA_WIDTH, height: ARENA_HEIGHT },
  });
  const positionRef = input.positionRef;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const engine = new Engine({
      canvasElement: canvas,
      width: ARENA_WIDTH,
      height: ARENA_HEIGHT,
      backgroundColor: BG_COLOR,
    });
    buildArena(engine);
    // buildArena places both player actors at their spawns; drive mine from local prediction.
    const spawn = playerColor === "p1" ? P1_SPAWN : P2_SPAWN;
    const mine = engine.currentScene.actors.find(
      (a) => a.pos.x === spawn.x && a.pos.y === spawn.y,
    );
    engine.on("preupdate", () => {
      if (mine) mine.pos.setTo(positionRef.current.x, positionRef.current.y);
    });
    void engine.start();
    return () => engine.dispose();
  }, [playerColor, positionRef]);

  const me = gunState[playerColor];
  return (
    <div
      style={{ position: "relative", width: ARENA_WIDTH, height: ARENA_HEIGHT, cursor: "none" }}
      onMouseMove={input.onMouseMove}
      onClick={input.onShoot}
    >
      <canvas ref={canvasRef} width={ARENA_WIDTH} height={ARENA_HEIGHT} />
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
      </div>
    </div>
  );
}
