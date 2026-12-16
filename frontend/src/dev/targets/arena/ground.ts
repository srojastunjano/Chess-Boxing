// Ground layers: base field, ember veins, iso-line brush strokes, ash drift and base pads. Static: render once, then blit.
import { ARENA_HEIGHT as H, ARENA_WIDTH as W, SAFE_ZONE } from "@chess-boxing/types/arena";
import { PALETTE as P } from "@chess-boxing/types/palette";
import { css, makeNoise, makeVitality, mix, rampColor, rgb, type RGB } from "./field";

export const GROUND_SEED = 1600800;
const CELL = 8;
const GW = W / CELL;
const GH = H / CELL;
const STROKES = 5200;
const WIND = { x: -0.72, y: 0.69 }; // ash drifts toward the forest corner

export const vitality = makeVitality(GROUND_SEED);

/** Small seeded PRNG so every client paints the same ground. */
function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const smooth = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Paints the 1600x800 ground (world orientation) into `ctx`. */
export function paintGround(ctx: CanvasRenderingContext2D): void {
  const n = makeNoise(GROUND_SEED + 7);
  const field = new Float32Array(GW * GH);
  const colors: RGB[] = [];
  const small = document.createElement("canvas");
  small.width = GW;
  small.height = GH;
  const sctx = small.getContext("2d")!;
  const img = sctx.createImageData(GW, GH);
  const ember = rgb(P.blight.emberRed);

  for (let j = 0; j < GH; j++) {
    for (let i = 0; i < GW; i++) {
      const x = (i + 0.5) * CELL;
      const y = (j + 0.5) * CELL;
      const s = vitality(x, y);
      field[j * GW + i] = s;
      let c = rampColor(Math.max(-1, Math.min(1, s + (n(x * 0.012, y * 0.012) - 0.5) * 0.28)));
      if (s < 0.05 && s > -0.8) {
        // ember veins: ridged noise, alive only in the burning band just below the front, kept faint
        const ridge = 1 - Math.abs(2 * n(x * 0.006 + 90, y * 0.006 + 40) - 1);
        c = mix(c, ember, smooth(0.84, 0.975, ridge) * Math.max(0, 1 - Math.abs((s + 0.35) / 0.42)) * 0.28);
      }
      colors.push(c);
      img.data.set([c[0], c[1], c[2], 255], (j * GW + i) * 4);
    }
  }
  sctx.putImageData(img, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(small, 0, 0, W, H);

  const rand = mulberry32(GROUND_SEED);
  const cellAt = (x: number, y: number) =>
    Math.min(GH - 1, Math.max(0, Math.floor(y / CELL))) * GW + Math.min(GW - 1, Math.max(0, Math.floor(x / CELL)));
  /** Brush direction: along the iso-line near the front, along a slow wind field deep inside a territory. */
  const dir = (x: number, y: number, flip: number): [number, number] => {
    const gx = vitality(x + 4, y) - vitality(x - 4, y);
    const gy = vitality(x, y + 4) - vitality(x, y - 4);
    const w = Math.min(1, Math.hypot(gx, gy) * 7);
    const iso = Math.atan2(gy, gx) + Math.PI / 2;
    const flow = n(x * 0.0025 + 200, y * 0.0025 + 200) * Math.PI * 3.2;
    const dx = w * Math.cos(iso) * flip + (1 - w) * Math.cos(flow);
    const dy = w * Math.sin(iso) * flip + (1 - w) * Math.sin(flow);
    const m = Math.hypot(dx, dy) || 1;
    return [dx / m, dy / m];
  };

  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  for (let k = 0; k < STROKES; k++) {
    let x = rand() * W;
    let y = rand() * H;
    const id = cellAt(x, y);
    const jitter = (rand() - 0.5) * 22;
    const [r, g, b] = colors[id]!;
    ctx.strokeStyle = css([r + jitter, g + jitter, b + jitter * 0.8], +(0.3 + rand() * 0.3).toFixed(2));
    ctx.lineWidth = (1.2 + rand() * 2.2) * (1 + 0.35 * Math.abs(field[id]!));
    const flip = rand() < 0.5 ? 1 : -1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let s = 0, steps = Math.round((22 * (0.55 + rand() * 0.75)) / 2.5); s < steps; s++) {
      const [dx, dy] = dir(x, y, flip);
      x += dx * 2.5;
      y += dy * 2.5;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  // ash crosses the front into the meadow (density falls off with distance); a few faint sparks on the burning side
  const ash = rgb(P.blight.charredGray);
  const spark = rgb(P.blight.moltenOrange);
  for (let k = 0; k < 80000; k++) {
    const x = rand() * W;
    const y = rand() * H;
    const s = field[cellAt(x, y)]!;
    if (s > 0 && rand() < Math.exp(-s * 5.5)) {
      const len = 1.5 + rand() * 4.5;
      ctx.strokeStyle = css(mix(ash, rgb(P.parchment), 0.25), +(0.25 + rand() * 0.3).toFixed(2));
      ctx.lineWidth = 1 + rand() * 1.2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + WIND.x * len, y + WIND.y * len);
      ctx.stroke();
    } else if (s < 0 && s > -0.8 && rand() < 0.02) {
      ctx.fillStyle = css(spark, +(0.2 + rand() * 0.2).toFixed(2));
      ctx.beginPath();
      ctx.arc(x, y, 0.8 + rand(), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // base pads: trodden soil square with a faint team tint and a dashed chalk border, inside SAFE_ZONE
  for (const [x, y, team] of [
    [0, H - SAFE_ZONE, P.team.p1.base],
    [W - SAFE_ZONE, 0, P.team.p2.base],
  ] as const) {
    ctx.fillStyle = css(mix(rgb(P.earth.soilBrown), rgb(team), 0.3), 0.7);
    ctx.fillRect(x, y, SAFE_ZONE, SAFE_ZONE);
    ctx.setLineDash([5, 4]);
    ctx.strokeStyle = css(rgb(P.parchment), 0.35);
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x + 1, y + 1, SAFE_ZONE - 2, SAFE_ZONE - 2);
    ctx.setLineDash([]);
  }
}
