import { useEffect, useRef, useState } from "react";
import { PALETTE, type TeamId } from "@chess-boxing/types/palette";
import { WEAPONS } from "@chess-boxing/types/weapons";
import { drawWeapon, naturalSize } from "../../../art/weapons/draw";
import { drawLane, LANE_H, LANE_W, LOOP_MS } from "../weapons/lane";
import { PROJ, SPRITES, TRAIL_S } from "../../../art/weapons/specs";
import "../weapons/weapons.css";

export const title = "Weapon sheet";

const SHEET_SCALE = 3;

/** DPR-aware canvas that redraws whenever `draw` changes. */
function Cv({ w, h, draw, className }: { w: number; h: number; draw: (ctx: CanvasRenderingContext2D) => void; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw(ctx);
  }, [w, h, draw]);
  return <canvas ref={ref} className={className} style={{ width: w, height: h }} />;
}

function Card({ i, team, anchors }: { i: number; team: TeamId; anchors: boolean }) {
  const wp = WEAPONS[i];
  const s = SPRITES[i];
  const dot = (ctx: CanvasRenderingContext2D, [x, y]: [number, number], color: string) => {
    ctx.beginPath();
    ctx.arc(72 + (x - s.w / 2) * SHEET_SCALE, 42 + (y - s.h / 2) * SHEET_SCALE, 3, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
    ctx.strokeStyle = PALETTE.ink;
    ctx.lineWidth = 1;
    ctx.stroke();
  };
  return (
    <figure className="tweap-card">
      <span>
        <b>{i + 1}</b> {wp.piece}
      </span>
      <Cv
        w={144}
        h={84}
        draw={(ctx) => {
          ctx.translate(72, 42);
          drawWeapon(ctx, i, naturalSize(i) * SHEET_SCALE, team, "center");
          ctx.setTransform(window.devicePixelRatio || 1, 0, 0, window.devicePixelRatio || 1, 0, 0);
          if (anchors) {
            dot(ctx, s.grip, PALETTE.blight.emberRed);
            dot(ctx, s.muzzle, PALETTE.earth.deepForest);
          }
        }}
      />
      <div className="tweap-icons">
        {[0, 1].map((k) => (
          <div key={k} className={k ? "tweap-icon tweap-sil" : "tweap-icon"}>
            <Cv
              w={42}
              h={42}
              draw={(ctx) => {
                ctx.translate(21, 21);
                drawWeapon(ctx, i, 38, team, "center");
              }}
            />
          </div>
        ))}
      </div>
      <strong>{wp.name}</strong>
      <span>
        {Number.isFinite(wp.damage) ? `${wp.damage} dmg` : "instant kill"} · {s.w}x{s.h} px
      </span>
    </figure>
  );
}

export default function WeaponsTarget() {
  const [team, setTeam] = useState<TeamId>("p1");
  const [anchors, setAnchors] = useState(true);
  const [sel, setSel] = useState(2);
  const reduced = useRef(matchMedia("(prefers-reduced-motion: reduce)").matches).current;
  const [playing, setPlaying] = useState(!reduced);
  const [slow, setSlow] = useState(false);
  const [t, setT] = useState(300);

  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      setT((v) => (v + (now - last) * (slow ? 0.25 : 1)) % LOOP_MS);
      last = now;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, slow]);

  const wp = WEAPONS[sel];
  const trail = wp.projectileSpeed ? Math.round(wp.projectileSpeed * (PROJ[sel].trailS ?? TRAIL_S)) : 0;
  return (
    <>
      <p>
        Sprites at 3x with grip (red) and muzzle (green) anchors; then the 48 px HUD icon and its solid silhouette. Teams tint accents only.{" "}
        <label>
          <input type="checkbox" checked={anchors} onChange={(e) => setAnchors(e.target.checked)} /> anchors
        </label>{" "}
        <label>
          team{" "}
          <select value={team} onChange={(e) => setTeam(e.target.value as TeamId)}>
            <option value="p1">forest</option>
            <option value="p2">ember</option>
          </select>
        </label>
      </p>
      <div className="tweap-grid">
        {WEAPONS.map((w, i) => (
          <Card key={w.name} i={i} team={team} anchors={anchors} />
        ))}
      </div>

      <h3>Preview lane</h3>
      <div className="tweap-picker">
        {WEAPONS.map((w, i) => (
          <button key={w.name} aria-pressed={i === sel} onClick={() => setSel(i)}>
            {i + 1} {w.name}
          </button>
        ))}
      </div>
      <p>
        {wp.name}: {wp.kind}, {Number.isFinite(wp.damage) ? `${wp.damage} dmg` : "instant kill"}, every {wp.fireIntervalMs} ms
        {wp.projectileSpeed ? `, ${wp.projectileSpeed} px/s, trail ${trail} px` : ""}, range {wp.range} px
        {wp.splashRadius ? `, splash ring ${wp.splashRadius} px (true scale)` : ""}. Target stands at 90% of range (max 520 px).
      </p>
      <Cv w={LANE_W} h={LANE_H} className="tweap-lane" draw={(ctx) => drawLane(ctx, sel, t, team, reduced)} />
      <div className="tweap-controls">
        <button onClick={() => setPlaying((p) => !p)}>{playing ? "Pause" : "Play"}</button>
        <label>
          <input type="checkbox" checked={slow} onChange={(e) => setSlow(e.target.checked)} /> slow-mo 0.25x
        </label>
        <input
          type="range"
          aria-label="Loop time"
          min={0}
          max={LOOP_MS}
          step={4}
          value={Math.round(t)}
          onChange={(e) => {
            setPlaying(false);
            setT(Number(e.target.value));
          }}
        />
        <span>{Math.round(t)} ms</span>
      </div>
    </>
  );
}
