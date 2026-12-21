import { useEffect, useState } from "react";
import type { TeamId } from "@chess-boxing/types/palette";
import { drawWeapon } from "../../art/weapons/draw";

/** Long side of the weapon silhouette inside the icon tile (ui.md 4.4). */
const ICON_SIZE = 42;
const BOX_W = 46;
const BOX_H = 34;

/**
 * Weapon `index` drawn side-on, facing right. Painted on an offscreen canvas and shown as an <img>, so the arena's
 * <canvas> stays the only canvas under the stage.
 */
export function WeaponIcon({ index, team }: { index: number; team: TeamId }) {
  const [src, setSrc] = useState("");
  useEffect(() => {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(BOX_W * dpr);
    canvas.height = Math.round(BOX_H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.translate(BOX_W / 2, BOX_H / 2);
    drawWeapon(ctx, index, ICON_SIZE, team, "center");
    setSrc(canvas.toDataURL());
  }, [index, team]);
  return <img src={src || undefined} className="weapon-icon" width={BOX_W} height={BOX_H} alt="" />;
}
