import { useState } from "react";
import type { Phase } from "../../../../../types/index";
import { PhaseBannerRun } from "../../../components/PhaseBanner";
import { DesignCanvas } from "../TargetHost";
import "../ui/ui.css";

export const title = "Phase transition";

interface Run {
  phase: Phase;
  from: Phase | null;
  round: number;
  nonce: number;
}

const FRAME = { width: 1366, height: 656 } as const; // 1366x768 minus the 112 px HUD strip

/** Stand-in stage so the wipe and banner can be reviewed without a match; the real stage is the board or the arena. */
const STAGE_FILL: Record<Phase, string> = {
  chess: "color-mix(in srgb, var(--earth-hay-gold) 55%, var(--earth-soil-brown))",
  gun: "color-mix(in srgb, var(--earth-moss) 60%, var(--blight-ash-black))",
};

export default function TransitionTarget() {
  const [run, setRun] = useState<Run>({ phase: "chess", from: null, round: 1, nonce: 0 });
  const [guns, setGuns] = useState(0);

  const trigger = (phase: Phase) => {
    const nextGuns = phase === "gun" ? guns + 1 : guns;
    setGuns(nextGuns);
    setRun({ phase, from: phase === "gun" ? "chess" : "gun", round: phase === "gun" ? nextGuns : nextGuns + 1, nonce: run.nonce + 1 });
  };
  const start = () => {
    setGuns(0);
    setRun({ phase: "chess", from: null, round: 1, nonce: run.nonce + 1 });
  };

  return (
    <>
      <div className="tui-bar">
        <span>
          <button type="button" className="tui-btn" data-testid="trigger-gun" onClick={() => trigger("gun")}>Trigger GUN</button>{" "}
          <button type="button" className="tui-btn" data-testid="trigger-chess" onClick={() => trigger("chess")}>Trigger CHESS</button>{" "}
          <button type="button" className="tui-btn" data-testid="trigger-start" onClick={start}>Match start (no wipe)</button>
        </span>
        <small>Overlay only: it never blocks pointer input. Honors prefers-reduced-motion (fade, no wipe).</small>
      </div>
      <DesignCanvas width={FRAME.width} height={FRAME.height}>
        <div
          data-testid="transition-stage"
          style={{ position: "relative", width: FRAME.width, height: FRAME.height, border: "3px solid var(--ink)", background: STAGE_FILL[run.phase], display: "grid", placeItems: "center" }}
        >
          <span style={{ fontFamily: "var(--font-display)", fontSize: 40, opacity: 0.5 }}>{run.phase === "gun" ? "ARENA" : "BOARD"}</span>
          {run.nonce > 0 && <PhaseBannerRun key={run.nonce} phase={run.phase} from={run.from} round={run.round} />}
        </div>
      </DesignCanvas>
    </>
  );
}
