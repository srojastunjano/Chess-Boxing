import { useEffect, useState } from "react";
import type { Phase } from "../../../types/index";
import { Panel } from "./ui/Panel";
import {
  advanceTrack,
  bannerSchedule,
  bannerText,
  startTrack,
  trackRound,
  wipeDirection,
  type BannerStage,
} from "./banner/timing";
import "./banner/banner.css";

const prefersReducedMotion = (): boolean =>
  typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export interface PhaseBannerRunProps {
  phase: Phase;
  /** Phase before this one, or null at match start (banner without wipe). */
  from: Phase | null;
  round: number;
}

/** One ~1.5 s transition: wipe band plus banner sign. Renders nothing once finished; remount (new key) to replay. */
export function PhaseBannerRun({ phase, from, round }: PhaseBannerRunProps) {
  const [reduced] = useState(prefersReducedMotion);
  const [stage, setStage] = useState<BannerStage>("pop");

  useEffect(() => {
    const timers = bannerSchedule(reduced).map(({ stage: next, atMs }) => setTimeout(() => setStage(next), atMs));
    return () => timers.forEach(clearTimeout);
  }, [reduced]);

  if (stage === "done") return null;
  const wipe = reduced ? null : wipeDirection(from, phase);
  return (
    <div className={`phase-banner-layer${reduced ? " phase-banner-layer--reduced" : ""}`} aria-hidden="true">
      {wipe && (
        <div className={`pb-wipe pb-wipe--${wipe}`}>
          <div className="pb-wipe-fill" />
        </div>
      )}
      <Panel variant="wood" className={`pb-sign pb-sign--${stage}`}>
        {bannerText(phase, round)}
      </Panel>
    </div>
  );
}

/** Shows the transition banner over the stage whenever `phase` changes, and once when it first mounts (match start). */
export function PhaseBanner({ phase }: { phase: Phase }) {
  const [track, setTrack] = useState(() => startTrack(phase));
  const next = advanceTrack(track, phase);
  if (next !== track) setTrack(next);
  return <PhaseBannerRun key={next.key} phase={next.phase} from={next.from} round={trackRound(next)} />;
}
