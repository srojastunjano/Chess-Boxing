import type { ReactNode } from "react";

export interface PanelProps {
  variant: "wood" | "parchment";
  children: ReactNode;
  className?: string;
}

/** A painted sign: thick ink outline, slightly irregular corners, wood or parchment fill (styles in global.css). */
export function Panel({ variant, children, className }: PanelProps) {
  return <div className={`panel panel--${variant}${className ? ` ${className}` : ""}`}>{children}</div>;
}
