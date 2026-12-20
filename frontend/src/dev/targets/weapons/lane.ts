// Preview lane: a pure function of (weapon, time) that draws a looping shot with real stats (speed, range, spread, bounces, curve, splash).
import { PALETTE, type TeamId } from "@chess-boxing/types/palette";
import { PLAYER_RADIUS } from "@chess-boxing/types/arena";
import { WEAPONS } from "@chess-boxing/types/weapons";
import { drawCharacter, drawShadow } from "../../../art/drawCharacter";
import { PIECE_SPECS } from "../../../art/pieces";
import { hitPose, idlePose } from "../../../art/pose";
import { hash } from "../../../art/shapes";
import {
  drawBeam, drawDamageNumber, drawHitSplat, drawMuzzleFlash, drawProjectile, drawSwipe, drawTrail, naturalSize, drawWeapon,
} from "../../../art/weapons/draw";
import { BEAM_MS, FRAME_MS, juice, PROJ, SPRITES, SWIPE_MS, TRAIL_S } from "../../../art/weapons/specs";

export const LANE_W = 720;
export const LANE_H = 380;
export const LOOP_MS = 2600;
const WALL = 10;
const CH = 80; // character size, px (pawn about 56 tall)
const SX = 70;
const FEET = 214;
const BOING_AIM = (-66 * Math.PI) / 180;
const TAU = Math.PI * 2;
type Pt = [number, number];
interface Ev {
  t: number;
  x: number;
  y: number;
  /** hit = lands on the dummy; end = projectile dies; spark = bounce. */
  kind: "hit" | "end" | "spark";
}

export function drawLane(ctx: CanvasRenderingContext2D, index: number, t: number, team: TeamId, reduced: boolean): void {
  const w = WEAPONS[index];
  const pr = PROJ[index];
  const J = juice(w.damage);
  const boing = pr.shape === "spring";
  const boom = pr.shape === "boom";
  const melee = w.kind === "melee";
  const scan = w.kind === "hitscan";
  const aim = boing ? BOING_AIM : boom ? -Math.PI / 2 : 0;
  const sp = PIECE_SPECS[w.piece];
  const reach = sp.armLen * CH * Math.cos(0.4);
  const hand: Pt = [SX + reach * Math.cos(aim), FEET + sp.shoulder[1] * CH + reach * Math.sin(aim)];
  const { grip, muzzle: mz } = SPRITES[index];
  const [lx, ly] = [mz[0] - grip[0], mz[1] - grip[1]];
  const [mx, my] = [hand[0] + lx * Math.cos(aim) - ly * Math.sin(aim), hand[1] + lx * Math.sin(aim) + ly * Math.cos(aim)];
  const dummyX = melee ? SX + 50 : SX + Math.min(520, w.range * 0.9);
  const dummyY = FEET + PIECE_SPECS.pawn.shoulder[1] * CH;
  const foe: TeamId = team === "p1" ? "p2" : "p1";
  const V = w.projectileSpeed ?? 0;

  // --- schedule: volleys x burst rounds x pellets; each ray has a path, a life and maybe a hit time (seconds) ---
  const lo = WALL + 3;
  const span = LANE_H - WALL - 3 - lo;
  const vy = V * Math.abs(Math.sin(BOING_AIM));
  const bounceT = (k: number) => (my - lo + (k - 1) * span) / vy;
  const pathAt = (u: number, a: number): Pt => {
    if (boom) {
      const om = w.curveRadPerSec ?? 1;
      const th = -Math.PI / 2 + om * u;
      return [mx + (V / om) * (Math.sin(th) + 1), my - (V / om) * Math.cos(th)];
    }
    const x = mx + V * Math.cos(a) * u;
    if (!boing) return [x, my + V * Math.sin(a) * u];
    const z = (((my - vy * u - lo) % (2 * span)) + 2 * span) % (2 * span);
    return [x, lo + (z > span ? 2 * span - z : z)];
  };
  const n = w.pellets ?? 1;
  const angles = Array.from({ length: n }, (_, j) => (boing ? BOING_AIM : 0) + (n > 1 ? (j - (n - 1) / 2) * ((w.spreadRad ?? 0) / (n - 1)) : 0));
  const volleys = boing || boom || w.fireIntervalMs >= 1200 ? 1 : Math.min(4, Math.round(1200 / w.fireIntervalMs));
  const events: Ev[] = [];
  const fx: (() => void)[] = []; // drawn after the characters
  const flashMs = J.frames * FRAME_MS * (reduced ? 0.5 : 1);
  for (let v = 0; v < volleys; v++) {
    for (let b = 0; b < (w.burstCount ?? 1); b++) {
      const t0 = v * w.fireIntervalMs + b * (w.burstIntervalMs ?? 0);
      const u = (t - t0) / 1000;
      if (u < 0) continue;
      // muzzle flash and the instant effects (beam, swipe)
      const ms = u * 1000;
      const at = (x: number, y: number, rot: number, draw: () => void) =>
        fx.push(() => {
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(rot);
          draw();
          ctx.restore();
        });
      if (ms < flashMs && !melee) at(mx, my, aim, () => drawMuzzleFlash(ctx, index, ms / flashMs));
      if (scan && ms < BEAM_MS) at(mx, my, 0, () => drawBeam(ctx, dummyX - PLAYER_RADIUS - mx, ms / BEAM_MS));
      if (melee && ms < SWIPE_MS) at(SX, dummyY, 0, () => drawSwipe(ctx, w.range, ms / SWIPE_MS));
      if (scan || melee) {
        events.push({ t: t0 + (melee ? 70 : 0), x: dummyX - PLAYER_RADIUS, y: scan ? my : dummyY, kind: "hit" });
        continue;
      }
      for (const a of angles) {
        const yAtDummy = my + Math.tan(a) * (dummyX - mx);
        const hits = !boing && !boom && Math.abs(yAtDummy - dummyY) <= PLAYER_RADIUS + 2;
        let life = Math.min(w.range / V, boing ? bounceT((w.bounces ?? 0) + 1) : (LANE_W - mx) / (V * Math.cos(a)));
        if (hits) life = (dummyX - PLAYER_RADIUS - mx) / (V * Math.cos(a));
        if (boing) for (let k = 1; k <= (w.bounces ?? 0) + 1; k++) events.push({ t: t0 + bounceT(k) * 1000, x: mx + V * Math.cos(a) * bounceT(k), y: k % 2 ? lo : lo + span, kind: k > (w.bounces ?? 0) ? "end" : "spark" });
        else if (hits || boom) events.push({ t: t0 + life * 1000, x: pathAt(life, a)[0], y: pathAt(life, a)[1], kind: hits ? "hit" : "end" });
        if (u >= life) continue;
        // projectile head with a trail sampled from its own path (curved for the boomerang and boing)
        const trailS = pr.trailS ?? TRAIL_S;
        const pts = Array.from({ length: 9 }, (_, i) => pathAt(Math.max(0, u - (trailS * (8 - i)) / 8), a));
        const [x, y] = pathAt(u, a);
        const [x2, y2] = pathAt(u + 0.004, a);
        const sinceBounce = boing ? Math.min(...[1, 2, 3, 4].map((k) => u - bounceT(k)).filter((d) => d >= 0), 1) : 1;
        fx.push(() => drawTrail(ctx, pts, pr.color, pr.core * 0.7));
        at(x, y, Math.atan2(y2 - y, x2 - x), () => drawProjectile(ctx, index, t, sinceBounce < 0.1 ? 0.7 + 3 * sinceBounce : 1));
      }
    }
  }

  // --- frame: ground, shake, characters, projectiles and effects ---
  const hits = events.filter((e) => e.kind === "hit" && e.t <= t);
  const lastHit = hits.sort((a, b) => b.t - a.t)[0];
  const shake = reduced || !lastHit ? 0 : J.shake * Math.max(0, 1 - (t - lastHit.t) / J.shakeMs);
  ctx.save();
  ctx.translate(hash(Math.floor(t / FRAME_MS)) * shake, hash(Math.floor(t / FRAME_MS) + 999) * shake);
  ctx.fillStyle = PALETTE.earth.moss;
  ctx.fillRect(0, 0, LANE_W, LANE_H);
  ctx.fillStyle = PALETTE.blight.charredGray; // ruin walls: the Boing Blaster bounces off these
  ctx.strokeStyle = PALETTE.ink;
  ctx.lineWidth = 3;
  for (const y of [0, LANE_H - WALL]) {
    ctx.fillRect(0, y, LANE_W, WALL);
    ctx.strokeRect(0, y, LANE_W, WALL);
  }
  const hp = lastHit ? hitPose(Math.min(1, (t - lastHit.t) / 400)) : idlePose(t, 1);
  const sy = 1 + (hp.squashY - 1) * ((1 - J.squash) / 0.3) * (reduced ? 0.5 : 1);
  const body = (x: number, piece: typeof w.piece, id: TeamId, pose: typeof hp) => {
    ctx.save();
    ctx.translate(x, FEET);
    drawShadow(ctx, CH, pose);
    drawCharacter(ctx, piece, PALETTE.team[id], pose, CH);
    ctx.restore();
  };
  if (!boing && !boom) body(dummyX, "pawn", foe, lastHit ? { ...hp, squashX: 1 / sy, squashY: sy, aim: Math.PI } : { ...hp, aim: Math.PI });
  body(SX, w.piece, team, { ...idlePose(t), aim });
  ctx.save();
  ctx.translate(hand[0], hand[1]);
  ctx.rotate(aim);
  drawWeapon(ctx, index, naturalSize(index), team);
  ctx.restore();
  fx.forEach((f) => f());

  for (const e of events) {
    const p = (t - e.t) / 1000;
    if (p < 0) continue;
    ctx.save();
    ctx.translate(e.x, e.y);
    if (e.kind === "spark") {
      if (p < 0.16) {
        for (const [R, color] of [[1, PALETTE.earth.hayGold], [0.45, PALETTE.parchment]] as const) {
          ctx.beginPath();
          for (let i = 0; i < 12; i++) {
            const r = (i % 2 ? 5 : 16) * R * (1 - p * 4);
            ctx.lineTo(Math.cos((i / 12) * TAU) * r, Math.sin((i / 12) * TAU) * r);
          }
          ctx.closePath();
          ctx.fillStyle = color;
          ctx.fill();
          if (R === 1) {
            ctx.strokeStyle = PALETTE.ink;
            ctx.lineWidth = 1.4;
            ctx.stroke();
          }
        }
      }
    } else if (p < 0.26) drawHitSplat(ctx, index, p / 0.26);
    if (w.splashRadius && e.kind === "hit" && p < 0.5) {
      ctx.beginPath();
      ctx.arc(0, 0, w.splashRadius * (1 - (1 - Math.min(1, p / 0.12)) ** 3), 0, TAU); // true to scale: radius = splashRadius px
      ctx.globalAlpha = (1 - p * 2) * 0.3;
      ctx.fillStyle = PALETTE.blight.moltenOrange;
      ctx.fill();
      ctx.globalAlpha = 1 - p * 2;
      ctx.setLineDash([6, 5]);
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = PALETTE.parchment;
      ctx.stroke();
    }
    ctx.restore();
    if (e.kind === "hit" && p < 0.7) {
      ctx.save();
      ctx.translate(dummyX, dummyY - 52);
      drawDamageNumber(ctx, index, p / 0.7, reduced);
      ctx.restore();
    }
  }
  ctx.restore();
}
