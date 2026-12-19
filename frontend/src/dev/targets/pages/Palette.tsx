import { PALETTE, type TeamId } from "@chess-boxing/types/palette";
import { CharacterCanvas } from "../../../art/CharacterCanvas";

export const title = "Palette & values";

const TEAMS: TeamId[] = ["p1", "p2"];

/** Matrices are applied in linearRGB (the SVG filter default). Deuteranopia: Machado et al. 2009, severity 1.0. */
const DEUTAN = "0.367 0.861 -0.228 0 0  0.280 0.673 0.047 0 0  -0.012 0.043 0.969 0 0  0 0 0 1 0";

interface Swatch {
  token: string;
  hex: string;
}

/** Flattens PALETTE into [group, swatches[]] (group = first key; `name` fields are skipped). */
function groups(): [string, Swatch[]][] {
  const walk = (node: object, path: string[]): Swatch[] =>
    Object.entries(node).flatMap(([k, v]) =>
      k === "name" ? [] : typeof v === "string" ? [{ token: [...path, k].join("."), hex: v }] : walk(v, [...path, k]),
    );
  const loose: Swatch[] = [];
  const out: [string, Swatch[]][] = [];
  for (const [k, v] of Object.entries(PALETTE)) {
    if (typeof v === "string") loose.push({ token: k, hex: v });
    else out.push([k, walk(v, [k])]);
  }
  return [["ink, paper, wood, skin", loose], ...out];
}

const lin = (c: number): number => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

/** WCAG relative luminance, 0 (black) .. 1 (white). */
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => lin(parseInt(hex.slice(i, i + 2), 16) / 255));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Gray with the same luminance, as an sRGB hex (what value separation looks like without hue). */
function gray(y: number): string {
  const v = Math.round(255 * (y <= 0.0031308 ? y * 12.92 : 1.055 * y ** (1 / 2.4) - 0.055));
  return `rgb(${v}, ${v}, ${v})`;
}

const textOn = (y: number): string => (y > 0.18 ? PALETTE.ink : PALETTE.parchment);

export default function PaletteTarget() {
  const views = [
    { label: "Normal", style: undefined },
    { label: "Deuteranopia (simulated)", style: { filter: "url(#target-deutan)" } },
    { label: "Grayscale (values only)", style: { filter: "grayscale(1)" } },
  ];
  return (
    <>
      <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden>
        <filter id="target-deutan">
          <feColorMatrix type="matrix" values={DEUTAN} />
        </filter>
      </svg>

      <p>Each swatch: token and hex on the left; relative luminance and the same value as gray on the right.</p>
      {groups().map(([group, swatches]) => (
        <section key={group}>
          <h3>{group}</h3>
          <div className="target-swatches">
            {swatches.map(({ token, hex }) => {
              const y = luminance(hex);
              return (
                <div key={token} className="target-swatch">
                  <span style={{ background: hex, color: textOn(y) }}>
                    {token}
                    <br />
                    {hex}
                  </span>
                  <span style={{ background: gray(y), color: textOn(y) }}>
                    Y {y.toFixed(3)}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      ))}

      <h3>Team identification under color-blindness</h3>
      <p>Forest (P1) and ember (P2) are green vs red; hue alone is a weak team cue.</p>
      <div className="target-demo">
        {views.map(({ label, style }) => (
          <figure key={label}>
            <div style={style}>
              {TEAMS.map((t) => (
                <CharacterCanvas key={t} piece="pawn" team={t} size={128} animate="none" />
              ))}
            </div>
            <figcaption>{label}</figcaption>
          </figure>
        ))}
      </div>
    </>
  );
}
