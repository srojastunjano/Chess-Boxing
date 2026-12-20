// Faces: small ink dot eyes and a simple mouth; expressions are a few strokes each.
import { PALETTE } from "@chess-boxing/types/palette";
import type { Expression } from "./pose";

export interface FaceLayout {
  /** Eye line offset below the head center, in head radii. */
  eyeY: number;
  /** Mouth offset below the head center, in head radii. */
  mouthY: number;
}

/** (x, y) is the head center, `hr` the head radius, `lw` the ink outline width; all in px. `phase` turns the dizzy spirals (radians). */
export function drawFace(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  hr: number,
  expression: Expression,
  blink: boolean,
  lw: number,
  layout: FaceLayout,
  phase = 0,
): void {
  const ex = hr * 0.36;
  const ey = y + hr * layout.eyeY;
  const my = y + hr * layout.mouthY;
  const er = Math.max(hr * 0.14, lw * 0.5);
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.strokeStyle = PALETTE.ink;
  ctx.fillStyle = PALETTE.ink;
  ctx.lineWidth = Math.max(lw * 0.7, 1);

  const dot = (cx: number, cy: number, r: number) => {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  };
  const line = (x1: number, y1: number, x2: number, y2: number) => {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  };
  const eyes = () => {
    for (const s of [-1, 1]) {
      if (blink) line(x + s * ex - er * 1.2, ey, x + s * ex + er * 1.2, ey);
      else dot(x + s * ex, ey, er);
    }
  };

  const smile = () => {
    ctx.beginPath();
    ctx.arc(x, my - hr * 0.12, hr * 0.28, Math.PI * 0.2, Math.PI * 0.8);
    ctx.stroke();
  };

  switch (expression) {
    case "neutral":
      eyes();
      smile();
      break;

    case "ko":
    case "dizzy": {
      // eyes on a skin patch; `x x` for ko, spirals turning with `phase` for dizzy
      ctx.lineWidth = Math.max(lw * (expression === "ko" ? 1 : 0.65), 1);
      for (const s of [-1, 1]) {
        const cx = x + s * ex;
        ctx.fillStyle = PALETTE.skin;
        ctx.beginPath();
        ctx.arc(cx, ey, er * 2.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        if (expression === "ko") {
          ctx.moveTo(cx - er * 1.4, ey - er * 1.4);
          ctx.lineTo(cx + er * 1.4, ey + er * 1.4);
          ctx.moveTo(cx + er * 1.4, ey - er * 1.4);
          ctx.lineTo(cx - er * 1.4, ey + er * 1.4);
        } else {
          for (let a = 0; a <= Math.PI * 4; a += 0.3) {
            const r = (a / (Math.PI * 4)) * er * 2.1;
            const px = cx + Math.cos(a * -s + phase) * r;
            const py = ey + Math.sin(a * -s + phase) * r;
            if (a) ctx.lineTo(px, py);
            else ctx.moveTo(px, py);
          }
        }
        ctx.stroke();
      }
      smile();
      break;
    }

    case "wince": {
      for (const s of [-1, 1]) {
        // > < squeezed eyes
        ctx.beginPath();
        ctx.moveTo(x + s * ex - s * er * 1.1, ey - er);
        ctx.lineTo(x + s * ex + s * er * 0.9, ey);
        ctx.lineTo(x + s * ex - s * er * 1.1, ey + er);
        ctx.stroke();
      }
      const w = hr * 0.6;
      ctx.beginPath();
      for (let i = 0; i <= 4; i++) {
        const px = x - w / 2 + (w * i) / 4;
        const py = my + (i % 2 ? -1 : 1) * hr * 0.07;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
      break;
    }

    case "grin": {
      eyes();
      const hw = hr * 0.4;
      const top = my - hr * 0.12;
      ctx.beginPath();
      ctx.moveTo(x - hw, top);
      ctx.lineTo(x + hw, top);
      ctx.bezierCurveTo(x + hw, top + hr * 0.55, x - hw, top + hr * 0.55, x - hw, top);
      ctx.closePath();
      ctx.fill();
      ctx.save();
      ctx.clip();
      ctx.fillStyle = PALETTE.blight.emberRed;
      ctx.beginPath();
      ctx.ellipse(x, top + hr * 0.4, hr * 0.2, hr * 0.12, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.stroke();
      break;
    }

    case "sweat": {
      eyes();
      for (const s of [-1, 1]) {
        // worried brows: inner ends raised
        line(x + s * (ex + hr * 0.2), ey - hr * 0.18, x + s * (ex - hr * 0.16), ey - hr * 0.34);
      }
      ctx.beginPath();
      ctx.arc(x, my + hr * 0.22, hr * 0.22, Math.PI * 1.2, Math.PI * 1.8);
      ctx.stroke();
      const drop = (dx: number, dy: number, s: number) => {
        ctx.beginPath();
        ctx.moveTo(dx, dy - s * 1.5);
        ctx.bezierCurveTo(dx + s * 0.3, dy - s * 0.9, dx + s, dy - s * 0.3, dx + s, dy + s * 0.3);
        ctx.arc(dx, dy + s * 0.3, s, 0, Math.PI);
        ctx.bezierCurveTo(dx - s, dy - s * 0.3, dx - s * 0.3, dy - s * 0.9, dx, dy - s * 1.5);
        ctx.closePath();
        ctx.fillStyle = PALETTE.parchment;
        ctx.fill();
        ctx.lineWidth = Math.max(lw * 0.4, 1);
        ctx.stroke();
      };
      drop(x - hr * 1.3, y - hr * 0.5, hr * 0.26);
      drop(x - hr * 1.5, y + hr * 0.15, hr * 0.17);
      break;
    }

    case "fumble": {
      // wobbly askew eyes looking down, mouth with the tongue poking out
      ctx.save();
      ctx.lineWidth = Math.max(lw * 0.5, 1);
      for (const s of [-1, 1]) {
        const cx = x + s * ex;
        const cy = ey + (s < 0 ? hr * 0.04 : -hr * 0.05);
        const r = er * (s < 0 ? 1.7 : 1.4);
        ctx.fillStyle = PALETTE.parchment;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        dot(cx + s * r * 0.15, cy + r * 0.45, r * 0.45);
      }
      ctx.restore();
      ctx.fillStyle = PALETTE.blight.emberRed;
      ctx.lineWidth = Math.max(lw * 0.5, 1);
      ctx.beginPath();
      ctx.ellipse(x + hr * 0.12, my + hr * 0.16, hr * 0.12, hr * 0.17, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.lineWidth = Math.max(lw * 0.7, 1);
      line(x - hr * 0.22, my, x + hr * 0.26, my - hr * 0.05);
      break;
    }
  }
  ctx.restore();
}
