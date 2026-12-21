import { useEffect, useRef } from "react";
import { PALETTE, type TeamId } from "@chess-boxing/types/palette";
import type { Piece } from "@chess-boxing/types/weapons";
import { drawCharacter, drawShadow } from "../../art/drawCharacter";
import type { Pose } from "../../art/pose";
import { ghostFrame, spriteFrame, type SpriteState } from "./anim";
import type { PieceCode } from "./chess";

const PIECES: Record<string, Piece> = { P: "pawn", N: "knight", B: "bishop", R: "rook", Q: "queen", K: "king" };
const NAMES: Record<string, string> = { P: "pawn", N: "knight", B: "bishop", R: "rook", Q: "queen", K: "king" };

export const teamOf = (code: PieceCode): TeamId => (code[0] === "w" ? "p1" : "p2");
export const pieceOf = (code: PieceCode): Piece => PIECES[code[1]];
export const pieceName = (code: PieceCode): string => `${code[0] === "w" ? "white" : "black"} ${NAMES[code[1]]}`;

/** Sprite height is 0.8 of the square, feet at 88% of its height; the canvas leaves room for hops and tall hats. */
function layout(sq: number) {
  const size = Math.round(sq * 0.8);
  const w = Math.ceil(size * 1.2);
  const h = Math.ceil(size * 1.5);
  return { size, w, h, left: sq / 2 - w / 2, top: sq * 0.88 - (h - size * 0.1) };
}

/** Sets up a DPR-aware 2D context whose origin is the ground point between the feet. */
function prepare(canvas: HTMLCanvasElement, w: number, h: number, size: number): CanvasRenderingContext2D | null {
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const dpr = window.devicePixelRatio || 1;
  if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, w, h);
  ctx.translate(w / 2, h - size * 0.1);
  return ctx;
}

function drawPiece(ctx: CanvasRenderingContext2D, code: PieceCode, pose: Pose, size: number): void {
  drawShadow(ctx, size, pose);
  drawCharacter(ctx, pieceOf(code), PALETTE.team[teamOf(code)], pose, size);
}

export interface PieceSpriteProps extends Omit<SpriteState, "seed"> {
  code: PieceCode;
  /** Square edge in px. */
  sq: number;
  /** Desyncs the idle breathing between pieces. */
  seed: number;
}

/** A piece standing on its square: fills the square (so it is a click target) and draws the character over it. */
export function PieceSprite({ code, sq, seed, hop, drop, victor, checked, carried, idle, motion }: PieceSpriteProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const born = useRef<number | null>(null);
  const checkedAt = useRef<number | null>(null);
  const { size, w, h, left, top } = layout(sq);

  useEffect(() => {
    checkedAt.current = checked ? performance.now() : null;
  }, [checked]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    born.current ??= performance.now();
    const state: SpriteState = { hop, drop, victor, checked, carried, idle, motion, seed };
    const draw = (now: number): boolean => {
      const frame = spriteFrame(state, now - (born.current ?? now), checkedAt.current === null ? null : now - checkedAt.current, now);
      const c = prepare(canvas, w, h, size);
      if (!c) return false;
      drawPiece(c, code, frame.pose, size);
      wrap.style.transform = frame.ox || frame.oy || frame.shake ? `translate(${frame.ox * sq + frame.shake}px, ${frame.oy * sq}px)` : "";
      return frame.busy || idle;
    };
    let raf = 0;
    const tick = (now: number) => {
      if (draw(now)) raf = requestAnimationFrame(tick);
    };
    tick(performance.now());
    return () => cancelAnimationFrame(raf);
  }, [code, sq, size, w, h, seed, hop, drop, victor, checked, carried, idle, motion]);

  return (
    <div ref={wrapRef} className={`cb-piece${carried ? " cb-piece--carried" : ""}`} data-piece={code} role="img" aria-label={pieceName(code)}>
      <canvas ref={canvasRef} style={{ left, top, width: w, height: h }} />
    </div>
  );
}

/** A captured piece: waits for the capturer to land (`hitMs`), flattens, and poofs into dust; renders nothing once done. */
export function GhostSprite({ code, sq, hitMs }: { code: PieceCode; sq: number; hitMs?: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { size, w, h, left, top } = layout(sq);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const ctx = prepare(canvas, w, h, size);
      if (!ctx) return;
      const f = ghostFrame(now - start, hitMs);
      if (f.done) return;
      ctx.save();
      ctx.globalAlpha = f.alpha;
      drawPiece(ctx, code, f.pose, size);
      ctx.restore();
      for (const p of f.puffs) {
        ctx.globalAlpha = p.alpha;
        ctx.beginPath();
        ctx.arc(p.x * size, p.y * size, p.r * size, 0, Math.PI * 2);
        ctx.fillStyle = PALETTE.parchment;
        ctx.fill();
        ctx.strokeStyle = PALETTE.ink;
        ctx.lineWidth = Math.max(1.4, size * 0.03);
        ctx.stroke();
      }
      raf = requestAnimationFrame(tick);
    };
    tick(start);
    return () => cancelAnimationFrame(raf);
  }, [code, sq, size, w, h, hitMs]);

  return (
    <div className="cb-ghost" data-ghost={code} aria-hidden="true">
      <canvas ref={canvasRef} style={{ left, top, width: w, height: h }} />
    </div>
  );
}
