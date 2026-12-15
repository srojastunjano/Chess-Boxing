import { useEffect, useRef } from "react";
import { PALETTE, type TeamId } from "@chess-boxing/types/palette";
import type { Piece } from "@chess-boxing/types/weapons";
import { drawCharacter, drawShadow } from "./drawCharacter";
import { idlePose, restPose, type Pose } from "./pose";

export interface CharacterCanvasProps {
  piece: Piece;
  team: TeamId;
  /** Character height in px at rest. */
  size: number;
  /** Draws this pose instead of animating. */
  pose?: Pose;
  animate?: "idle" | "none";
  /** Desyncs the idle animation between characters. */
  seed?: number;
  className?: string;
}

/** A <canvas> with room around the character for squash, hops and reaching arms; DPR-aware. */
export function CharacterCanvas({ piece, team, size, pose, animate = "idle", seed = 0, className }: CharacterCanvasProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  const width = Math.ceil(size * 1.2);
  const height = Math.ceil(size * 1.5);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const dpr = window.devicePixelRatio || 1;
    if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
    }
    const render = (p: Pose) => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);
      ctx.translate(width / 2, height - size * 0.1);
      drawShadow(ctx, size, p);
      drawCharacter(ctx, piece, PALETTE.team[team], p, size);
    };
    if (pose || animate === "none") {
      render(pose ?? restPose());
      return;
    }
    let raf = 0;
    const tick = (t: number) => {
      render(idlePose(t, seed));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [piece, team, size, pose, animate, seed, width, height]);

  return <canvas ref={ref} className={className} style={{ width, height }} />;
}
