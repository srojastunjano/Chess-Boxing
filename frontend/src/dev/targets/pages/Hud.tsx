import { useState } from "react";
import { DesignCanvas } from "../TargetHost";
import { Nameplate } from "../../../components/HudStrip";
import { GunOverlay, HudFrame, ME, OPP, type GunState, type Phase } from "../ui/MockHud";

export const title = "HUD mock";

const SIZES = { sm: [1366, 768], lg: [1920, 1080] } as const;

export default function HudTarget() {
  const [size, setSize] = useState<"sm" | "lg">("sm");
  const [phase, setPhase] = useState<Phase>("chess");
  const [gun, setGun] = useState<GunState>("normal");
  const btn = <T extends string>(cur: T, set: (v: T) => void, v: T, label: string) => (
    <button type="button" className="tui-btn" aria-pressed={cur === v} onClick={() => set(v)}>{label}</button>
  );
  return (
    <>
      <div className="tui-bar">
        <span>{btn(size, setSize, "sm", "1366x768")} {btn(size, setSize, "lg", "1920x1080")}</span>
        <span>{btn(phase, setPhase, "chess", "Chess")} {btn(phase, setPhase, "gun", "Gun")}</span>
        {phase === "gun" && <span>{btn(gun, setGun, "normal", "Normal")} {btn(gun, setGun, "low", "Low HP")} {btn(gun, setGun, "reload", "Reloading")}</span>}
        <small>Sample data only. Players &quot;You&quot; / &quot;Opponent&quot;.</small>
      </div>
      <DesignCanvas width={SIZES[size][0]} height={SIZES[size][1]}>
        <HudFrame size={size} phase={phase} gun={gun} />
      </DesignCanvas>
      <div className="tui-states">
        {(["normal", "low", "reload"] as const).map((s) => (
          <figure key={s}><GunOverlay state={s} /><figcaption>Gun overlay: {s === "low" ? "low HP (ghost bar)" : s === "reload" ? "reloading" : "normal"}</figcaption></figure>
        ))}
        <figure><div style={{ width: 420 }}><Nameplate player={ME} phase="chess" side="me" /></div><figcaption>Nameplate: own clock running</figcaption></figure>
        <figure><div style={{ width: 420 }}><Nameplate player={{ ...OPP, chessTimeMs: 7_400, isToMove: true }} phase="chess" side="opp" /></div><figcaption>Nameplate: low time (under 10 s)</figcaption></figure>
      </div>
    </>
  );
}
