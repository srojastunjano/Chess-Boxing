// Shared color palette; the single source of truth for colors (see DESIGN.md, "Visual design"). Used by the client.

export const PALETTE = {
  ink: "#2A1E17", // thick outlines, text
  parchment: "#F3E3C0", // panels
  wood: "#8A5A33", // signs, board frame
  woodShade: "#5E3B20",
  skin: "#F2C9A0", // character face and hands; never team-tinted
  skinShade: "#D9A47A",
  earth: { moss: "#6B8E3D", deepForest: "#2F5D3A", leafOlive: "#8A9A4B", soilBrown: "#6B4A2F", hayGold: "#D9B24C" },
  blight: { ashBlack: "#1E1B1A", charredGray: "#4A4542", emberRed: "#C8402A", moltenOrange: "#F07A2B" },
  mood: { dusk: "#4A4E80" }, // gun-phase dusk grade (blue-violet), multiplied over the arena
  board: { light: "#E2C27D", dark: "#9A6B45" },
  team: {
    p1: { name: "forest", base: "#2F5D3A", shade: "#1F3F27", highlight: "#5C8F5A" },
    p2: { name: "ember", base: "#C8402A", shade: "#8A2A1B", highlight: "#F07A2B", body: "#DC5D2B" }, // body: base and highlight mixed 50%; the lifted main fill (base becomes the shade band)
  },
} as const;

export type TeamId = keyof typeof PALETTE.team;
export type TeamPalette = (typeof PALETTE.team)[TeamId];
