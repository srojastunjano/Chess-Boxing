import { useEffect, useRef, useState } from "react";
import { PALETTE, type TeamId } from "@chess-boxing/types/palette";
import { WEAPONS } from "@chess-boxing/types/weapons";
import { drawWeapon, naturalSize } from "../weapons/draw";
import { SPRITES } from "../weapons/specs";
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
    </>
  );
}
