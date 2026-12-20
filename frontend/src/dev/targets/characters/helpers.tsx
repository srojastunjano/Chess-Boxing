// Helpers for the character-sheet target: a static sprite canvas (color or solid silhouette), pixel measuring, a clock.
import { useEffect, useRef, useState } from "react";
import { PALETTE, type TeamPalette } from "@chess-boxing/types/palette";
import type { Piece } from "@chess-boxing/types/weapons";
import { drawCharacter, drawShadow } from "../../../art/drawCharacter";
import { restPose, type Pose } from "../../../art/pose";

/** Same canvas box and ground point as CharacterCanvas: origin at bottom center, 0.1 * size above the bottom edge. */
export const boxOf = (size: number) => ({ w: Math.ceil(size * 1.2), h: Math.ceil(size * 1.5) });
const GROUND = 0.1;

export interface SpriteProps {
  piece: Piece;
  team: TeamPalette;
  size: number;
  pose?: Pose;
  /** Solid ink shape instead of color (the readability test). */
  silhouette?: boolean;
  /** Drawn at the character origin (units are px) after the character, e.g. guides. */
  extra?: (ctx: CanvasRenderingContext2D) => void;
}

export function Sprite({ piece, team, size, pose = restPose(), silhouette, extra }: SpriteProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  const { w, h } = boxOf(size);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.translate(w / 2, h - size * GROUND);
    if (!silhouette) drawShadow(ctx, size, pose);
    drawCharacter(ctx, piece, team, pose, size, { halo: !silhouette });
    extra?.(ctx);
    if (silhouette) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = "source-in";
      ctx.fillStyle = PALETTE.ink;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
  });
  return <canvas ref={ref} style={{ width: w, height: h }} />;
}

/** CSS px from the canvas top to the ground point, for drawing guides next to a Sprite. */
export const groundY = (size: number): number => boxOf(size).h - size * GROUND;

const cache = new Map<Piece, { top: number; half: number }>();

/** Rest-pose extent by pixel scan, in units of size (outline included): top height and max half-width. */
export function measure(piece: Piece): { top: number; half: number } {
  const hit = cache.get(piece);
  if (hit) return hit;
  const size = 200;
  const { w, h } = boxOf(size);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.translate(w / 2, h - size * GROUND);
  drawCharacter(ctx, piece, PALETTE.team.p1, restPose(), size, { halo: false });
  const { data } = ctx.getImageData(0, 0, w, h);
  let minY = h;
  let half = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] > 40) {
        minY = Math.min(minY, y);
        half = Math.max(half, Math.abs(x - w / 2));
      }
    }
  }
  const out = { top: (groundY(size) - minY) / size, half: half / size };
  cache.set(piece, out);
  return out;
}

/** requestAnimationFrame clock in ms; keep it inside small components so the page does not re-render. */
export function useClock(): number {
  const [t, setT] = useState(0);
  useEffect(() => {
    let raf = 0;
    const tick = (now: number) => {
      setT(now);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);
  return t;
}
