import { PALETTE } from "@chess-boxing/types/palette";

const kebab = (s: string): string => s.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

/** Flattens the palette into CSS custom properties, e.g. earth.moss -> --earth-moss, team.p1.base -> --team-p1-base. */
function flatten(node: object, prefix: string, out: Record<string, string>): void {
  for (const [key, value] of Object.entries(node)) {
    if (key === "name") continue;
    const name = prefix ? `${prefix}-${kebab(key)}` : kebab(key);
    if (typeof value === "string") out[`--${name}`] = value;
    else flatten(value, name, out);
  }
}

/** Writes PALETTE into CSS custom properties on the document root; call once before first render. */
export function applyTheme(): void {
  const vars: Record<string, string> = {};
  flatten(PALETTE, "", vars);
  for (const [name, value] of Object.entries(vars)) document.documentElement.style.setProperty(name, value);
}
