import { ARENA_HEIGHT, ARENA_WIDTH } from "@chess-boxing/types/arena";
import { useEffect, useRef, useState } from "react";
import type { Stage } from "../../../art/arena/cover";
import type { Phase } from "../../../art/arena/mood";
import { buildCache, drawScene, type Cache, type Opts } from "../arena/scene";
import { DesignCanvas } from "../TargetHost";
import "../arena/arena.css";

export const title = "Arena mock";

const STAGES = ["0 intact", "1 cracked", "2 nearly broken", "3 broken remnant"];

export default function ArenaTarget() {
  const [o, setO] = useState<Opts>({ phase: "chess", tier: 1, stage: 0, rotate: false, rects: false });
  const canvas = useRef<HTMLCanvasElement>(null);
  const cache = useRef<Cache | null>(null);
  const opts = useRef(o);
  opts.current = o;

  useEffect(() => {
    const ctx = canvas.current!.getContext("2d")!;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    const frame = (ms: number) => {
      cache.current = buildCache(cache.current, opts.current);
      drawScene(ctx, cache.current, opts.current, still ? 2 : ms / 1000);
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);

  const set = <K extends keyof Opts>(k: K, v: Opts[K]) => setO((p) => ({ ...p, [k]: v }));
  return (
    <>
      <div className="tarena-controls">
        <label>
          Phase{" "}
          <select value={o.phase} onChange={(e) => set("phase", e.target.value as Phase)}>
            <option value="chess">Chess (golden hour)</option>
            <option value="gun">Gun (dusk)</option>
          </select>
        </label>
        <label>
          Highest tier {o.tier}{" "}
          <input type="range" min={1} max={16} value={o.tier} onChange={(e) => set("tier", +e.target.value)} />
        </label>
        <label>
          Tree/rock damage{" "}
          <select value={o.stage} onChange={(e) => set("stage", +e.target.value as Stage)}>
            {STAGES.map((s, i) => (
              <option key={s} value={i}>
                {s}
              </option>
            ))}
          </select>
        </label>
        <label>
          <input type="checkbox" checked={o.rotate} onChange={(e) => set("rotate", e.target.checked)} /> Rotate view 180°
        </label>
        <label>
          <input type="checkbox" checked={o.rects} onChange={(e) => set("rects", e.target.checked)} /> Collision rects
        </label>
      </div>
      <DesignCanvas width={ARENA_WIDTH} height={ARENA_HEIGHT}>
        <canvas ref={canvas} width={ARENA_WIDTH} height={ARENA_HEIGHT} className="tarena-canvas" />
      </DesignCanvas>
    </>
  );
}
