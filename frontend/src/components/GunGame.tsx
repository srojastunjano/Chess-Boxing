import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Color, DisplayMode, Engine } from "excalibur";
import { PALETTE } from "@chess-boxing/types/palette";
import type { ProjectileState } from "../../../types/index";
import {
  ARENA_HEIGHT,
  ARENA_WIDTH,
  COVERS,
  PLAYER_RADIUS,
  type PlayerGunState,
} from "../game/arena";
import { createScene } from "../game/scene";
import { worldToView } from "../game/view";
import { useGunInput, type GunInputSocket } from "../hooks/useGunInput";
import { GunHud } from "./GunHud";

export interface GunGameProps {
  gunState: { p1: PlayerGunState; p2: PlayerGunState };
  /** HP of breakable cover by cover id; 0 means broken. */
  coverHp: Record<number, number>;
  projectiles: readonly ProjectileState[];
  playerColor: "p1" | "p2";
  /** Sends move/shot/reload messages to the backend. */
  socket: GunInputSocket;
}

/** Local prediction is trusted until it drifts this far (px) from the server position, then it snaps. */
const RECONCILE_SNAP_PX = 150;
/** Space kept below the arena when fitting it to the window (px). */
const BOTTOM_MARGIN = 16;

/** Scale (<= 1) that fits the whole arena into the element's width and the rest of the window's height. */
function useFitScale(ref: { readonly current: HTMLElement | null }): number {
  const [scale, setScale] = useState(1);
  useLayoutEffect(() => {
    const fit = () => {
      const el = ref.current;
      if (!el) return;
      const top = el.getBoundingClientRect().top + window.scrollY;
      const s = Math.min(1, el.clientWidth / ARENA_WIDTH, (window.innerHeight - top - BOTTOM_MARGIN) / ARENA_HEIGHT);
      setScale(Math.max(0.2, s));
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [ref]);
  return scale;
}

export function GunGame({ gunState, coverHp, projectiles, playerColor, socket }: GunGameProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fitRef = useRef<HTMLDivElement>(null);
  const scale = useFitScale(fitRef);

  // The engine loop reads the latest server state through this ref instead of being rebuilt on every update.
  const latest = useRef({ gunState, coverHp, projectiles, aim: { x: 0, y: 0 } });

  const input = useGunInput({
    socket,
    playerColor,
    arena: { width: ARENA_WIDTH, height: ARENA_HEIGHT },
    // Same rule as the server: breakable cover with no HP left no longer blocks movement.
    getCovers: () => COVERS.filter((c) => (latest.current.coverHp[c.id] ?? 1) > 0),
  });
  latest.current = { gunState, coverHp, projectiles, aim: input.crosshair };
  const positionRef = input.positionRef;
  const reconcile = input.reconcile;

  const me = gunState[playerColor];
  const crosshair = worldToView(input.crosshair, playerColor);

  // Reconcile local prediction with the server: on first state, while dead, on respawn and on large drift.
  const synced = useRef(false);
  const wasAlive = useRef(true);
  useEffect(() => {
    const respawned = !wasAlive.current && me.alive;
    wasAlive.current = me.alive;
    const p = positionRef.current;
    const drift = Math.hypot(me.position.x - p.x, me.position.y - p.y);
    if (!synced.current || !me.alive || respawned || drift > RECONCILE_SNAP_PX) {
      synced.current = true;
      reconcile(me.position);
    }
  }, [me, positionRef, reconcile]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const engine = new Engine({
      canvasElement: canvas,
      width: ARENA_WIDTH,
      height: ARENA_HEIGHT,
      displayMode: DisplayMode.Fixed,
      backgroundColor: Color.fromHex(PALETTE.earth.moss),
    });
    const other = playerColor === "p1" ? "p2" : "p1";
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const sync = createScene(engine, playerColor, reducedMotion);
    engine.on("preupdate", (e) => {
      const { gunState: g, coverHp: hp, projectiles: shots, aim } = latest.current;
      sync(
        {
          me: g[playerColor],
          opponent: g[other],
          myPosition: positionRef.current,
          coverHp: hp,
          projectiles: shots,
          aim,
        },
        e.elapsed,
      );
    });
    void engine.start();
    return () => engine.dispose();
  }, [playerColor, positionRef]);

  return (
    <div className="gun-game">
      <GunHud me={me} />
      <div ref={fitRef} style={{ display: "flex", justifyContent: "center" }}>
        <div style={{ width: ARENA_WIDTH * scale, height: ARENA_HEIGHT * scale }}>
          {/* The arena keeps its 1600x800 coordinates and is scaled with CSS, so mouse/click coordinates
              (input.ts clientToArena divides by the scaled bounding rect) and the crosshair stay in arena px. */}
          <div
            style={{
              position: "relative",
              width: ARENA_WIDTH,
              height: ARENA_HEIGHT,
              transform: `scale(${scale})`,
              transformOrigin: "top left",
              cursor: "none",
              background: PALETTE.earth.moss,
            }}
            onMouseMove={input.onMouseMove}
            onClick={input.onShoot}
          >
            <canvas ref={canvasRef} width={ARENA_WIDTH} height={ARENA_HEIGHT} style={{ display: "block" }} />
            <div
              style={{
                position: "absolute",
                left: crosshair.x - PLAYER_RADIUS / 2,
                top: crosshair.y - PLAYER_RADIUS / 2,
                width: PLAYER_RADIUS,
                height: PLAYER_RADIUS,
                border: "2px solid #d94141",
                borderRadius: "50%",
                boxSizing: "border-box",
                pointerEvents: "none",
              }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
