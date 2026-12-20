import type { ReactNode } from "react";
import { Panel } from "../ui/Panel";
import "./screens.css";

/** Wood sign with a title; `hanging` adds two ropes and a one-off swing on load. */
export function Sign({ title, hanging, className, children }: { title: string; hanging?: boolean; className?: string; children: ReactNode }) {
  return (
    <Panel variant="wood" className={`sign${hanging ? " sign--hanging" : ""}${className ? ` ${className}` : ""}`}>
      <h2>{title}</h2>
      {children}
    </Panel>
  );
}
