# Environment: map, ground, cover, props, mood

Environment chapter of the [art bible](README.md). Source of truth for the map is [DESIGN.md section 7](../../DESIGN.md#7-map) and [section 8, Teams and map art / Mood arc](../../DESIGN.md#teams-and-map-art); geometry is [`types/arena.ts`](../../types/arena.ts). This chapter never changes collision. Everything here is rendering only. New decisions are labelled **Proposal** and collected in [Open decisions](#8-open-decisions-this-chapter).

Live reference and how to view it:

```
npm run dev
open http://localhost:5173/?target=arena          # arena mock (real COVERS, phase, tier, damage, rotate)
open docs/art/studies/arena-ground.html            # p5 ground study (needs network for p5 from the CDN)
```

| Piece | File | Role |
|---|---|---|
| Arena mock target | `frontend/src/dev/targets/pages/Arena.tsx` | Controls and canvas, title "Arena mock" |
| Draw helpers (pure) | `frontend/src/art/arena/{field,ground,cover}.ts` | Vitality field and ramp, ground bake, cover art; used by the game and the target |
| Mood (pure) | `frontend/src/art/arena/mood.ts` | Tier darkening, tints, fog, ash, vignette; used by the game (`game/scene.ts`, gun phase) and the target |
| Target composition | `frontend/src/dev/targets/arena/scene.ts` | Target-only composition |
| Ground study | `docs/art/studies/arena-ground.{md,html}` | Philosophy and the generative viewer (p5, standalone) |

![Arena mock, chess phase, tier 1](img/arena-chess-tier1.png)

## 1. Layout and zones

Size 1600 x 800, fully visible, no camera. Layout is a half (the P1 side) plus its 180 degree rotation, so cover `id` and `id + 18` are mirrors. 36 covers: 16 walls, 8 trees, 12 rocks.

| Fact (from `COVERS`) | Value | Art consequence |
|---|---|---|
| Cover area share | walls 6.0%, trees 2.3%, rocks 12 pcs 8.1%, total about 16% | The arena is mostly ground; the ground still has to look finished |
| Spawn to spawn line | blocked | No instant duel at the start; the first fight happens around the front |
| Cells (40 px grid) with line of sight to the center | about 18% | The middle is crowded; open sightlines are the diagonal lanes and the far corners |
| Breakable covers | 8 trees (40 HP), 12 rocks (80 HP) | Damage stages must read at 1366x768 scale (0.85) |

### Cover map (P1-side half; mirror id = id + 18)

"Half" is which art the cover gets in the mock, decided by the sign of the vitality field at the cover center (reference ground seed). The mirror always gets the opposite half, so the split is exactly 18 / 18.

| id | Kind | Rect (x, y, w, h) | Half (mirror is opposite) | Proposed zone |
|---:|---|---|---|---|
| 0 | wall | 200, 540, 180, 32 | earthy | Base Court |
| 1 | wall | 200, 620, 32, 110 | earthy | Base Court |
| 2 | wall | 120, 330, 150, 32 | earthy | West Ruins |
| 3 | wall | 330, 300, 32, 200 | earthy | West Ruins |
| 4 | wall | 520, 120, 180, 32 | blight | North Grove |
| 5 | wall | 520, 190, 32, 100 | blight | North Grove |
| 6 | wall | 600, 520, 32, 140 | earthy | South Scree |
| 7 | wall | 440, 680, 150, 32 | earthy | South Scree |
| 8 | tree | 90, 150, 64, 64 | earthy | North Grove |
| 9 | tree | 400, 60, 60, 60 | blight | North Grove |
| 10 | tree | 250, 700, 60, 60 | earthy | Base Court |
| 11 | tree | 680, 230, 60, 60 | blight | North Grove |
| 12 | rock | 60, 460, 110, 100 | earthy | Base Court |
| 13 | rock | 440, 400, 120, 110 | earthy | Center Rocks |
| 14 | rock | 620, 30, 90, 80 | blight | North Grove |
| 15 | rock | 460, 560, 100, 90 | earthy | South Scree |
| 16 | rock | 680, 620, 70, 100 | blight | South Scree |
| 17 | rock | 580, 300, 60, 70 | blight | Center Rocks |

### Zones (**Proposal**; DESIGN section 10 lists exact zones as open)

Zones are art and level-design vocabulary only; they name existing cover clusters and add no gameplay. Boxes are for the P1-side half; each has a mirrored twin.

| Zone | Box (x, y, w, h) | Covers | Look | Gameplay read |
|---|---|---|---|---|
| Base Court | 0, 460, 400, 340 | 0, 1, 10, 12 | Trampled soil pad, ruin walls hugging the base, one tree, one mossy boulder | Safe approach, short walls to peek around |
| West Ruins | 100, 300, 270, 200 | 2, 3 | Long mossy wall pair forming an L | Blocks the western lane, bounce surface for the Boing Blaster |
| Center Rocks | 440, 300, 220, 210 | 13, 17 | Boulders at the front, where moss meets obsidian | Breakable mid-cover, the contested spot |
| North Grove | 60, 0, 700, 300 | 4, 5, 8, 9, 11, 14 | The tree cluster with a ruin; living and charred trees side by side | Wide cover, fast to break (trees 40 HP) |
| South Scree | 430, 520, 330, 260 | 6, 7, 15, 16 | Rocks and two ruin walls near the bottom | Heavy cover, rocks take 80 HP |
| Plains (everything else) | the diagonal front lanes and the far corners | none | Open meadow turning to ash | Long sightlines; the blight blend lives here |

### Sightlines, front and bases

| Element | Rule |
|---|---|
| Front | Zero contour of the vitality field, runs corner to corner on the anti-diagonal and is warped into peninsulas and tongues. No hard line ([DESIGN 8](../../DESIGN.md#teams-and-map-art)). It is exactly point-symmetric (section 2) |
| Ruin walls | Sit on both sides of the front as landmarks; same stone in both halves (moss on the earthy half, soot and a faint ember seam on the dark half) |
| Bases | Two `SAFE_ZONE` squares (40 px) in opposite corners. Art: trodden soil pad, team tint at 30% mixed into `earth.soilBrown`, dashed `parchment` chalk border at 35%. Never full-strength `team.*` on the ground |
| Spawns | `P1_SPAWN` and `P2_SPAWN` are the square corners facing the map; a 64 px sprite there clips at the arena edge, so previews inset it by 44 px |
| View rotation | Each client rotates the render 180 degrees so its own base is bottom-left ([DESIGN 8](../../DESIGN.md#teams-and-map-art)). Ground and positions rotate; **cover, character and prop art is drawn upright** at the rotated rect so the key light stays top-left (README 7). The mock's "Rotate view 180" implements exactly this |

![Rotated view with collision rects overlaid](img/arena-chess-rotated.png)

## 2. Ground layers

Ground is rank 5 of the [readability hierarchy](README.md#3-arena-readability-hierarchy): lowest contrast and saturation, static, no outline.

| # | Layer | How | Band (Y 0 to 1) | Notes |
|---|---|---|---|---|
| 1 | Base field | Vitality `v(p)` in (-1, 1), colored along a ramp, rendered at 8 px cells and smoothed up | Earthy 0.08 to 0.20, dark 0.01 to 0.06 | Inside the README ground band (0.06 to 0.30 earthy; 0.01 to 0.08 dark) |
| 2 | Blend / blight | Same field: the ramp passes hay, soil, char, ash around `v = 0`; ember veins from ridged noise only in the burning band below the front | Front zone 0.06 to 0.16 | Veins capped at 28% mix toward `blight.emberRed`; never full `blight.moltenOrange` |
| 3 | Detail strokes | About 5200 seeded short strokes along iso-lines near the front, wind flow far from it; color from the ground under them with value jitter of about 11 levels | Same as layer 1, plus or minus 5% | Local contrast under 1.3:1 |
| 4 | Decals | Ash flecks leaning toward the forest corner (density falls off as exp(-5.5 v) from the front), faint ember sparks on the burning side, base pads | Flecks 25% to 55% opacity, sparks 20% to 40% | Sparks are tiny (under 2 px) so they never read as bullets |

Ramp stops (token mix, then darkened and desaturated about 30% for greens and hay):

| `v` | 1 | 0.62 | 0.34 | 0.14 | 0.02 | -0.12 | -0.55 | -1 |
|---|---|---|---|---|---|---|---|---|
| Source | `earth.deepForest` + moss | `earth.moss` + deepForest | `earth.leafOlive` mix | `earth.hayGold` + soil (70%) | `earth.soilBrown` | `blight.charredGray` | charredGray + ashBlack | `blight.ashBlack` |
| Measured Y | 0.115 | 0.173 | 0.199 | 0.156 | 0.082 | 0.061 | 0.030 | 0.011 |

Fairness: `v(x, y) = tanh(k * (y/H - x/W + a * (g(x, y) - g(W - x, H - y))))` is antisymmetric by construction, so the two halves have equal area and every cover's mirror lands in the opposite half. It is unit-tested (`arena/field.test.ts`: `abs(v(p) + v(rot p)) < 1e-9`). The painted strokes and decals use one seeded PRNG and are not symmetric pixel for pixel; only the field is. Fairness of play comes from the field and the symmetric `COVERS`.

![p5 ground study, seed 12345](img/arena-ground-study.png)

Buried board (**Proposal**, study only): a faint warped 16 x 8 lattice with a dark square in the near-left corner, at most about 4 levels of value (default 0.04), as a hidden nod to the board. DESIGN section 7 says no visible grid, so it is off in the game mock.

## 3. Cover art

Collision rects never change ([DESIGN 7](../../DESIGN.md#7-map)); art lives inside or just above the rect.

### 3.1 Kind by half

| Kind | Earthy half | Dark half | Shape language (README 5) | Silhouette test |
|---|---|---|---|---|
| Wall (indestructible) | Weathered stone ruin, chamfered ends, block joints, moss dabs on the top edge | Same stone with soot dabs and a thin `blight.emberRed` seam | Rectangular, blocky | Rectangle with notched corners |
| Tree (40 HP) | Living tree: round overlapping canopy lumps, wood trunk | Charred snag: tapering trunk, angular forked bare branches, ash ring at the foot | Round and soft vs angular and spiky | Cloud on a stick vs forked antler |
| Rock (80 HP) | Mossy boulder: wobbled blob, moss cap, upper-left highlight | Obsidian-streaked rock: faceted polygon, `blight.moltenOrange` streaks | Rounded vs faceted | Smooth pebble vs cut gem |

Which art a cover gets is decided once from the sign of `v` at the cover center, with the fixed ground seed (**Proposal**: one constant shared by all clients, since `COVERS` is shared). It is deterministic, so both clients agree.

### 3.2 Damage stages

Stages match `coverStage(hp, maxHp)` in `frontend/src/game/draw.ts`: 0 above 2/3 of max HP, 1 above 1/3, 2 otherwise. Walls ignore stage. The broken remnant is a **Proposal** (stage 3) for when HP reaches 0 and the collision rect is gone; cover stays broken for the match ([DESIGN 7](../../DESIGN.md#7-map)).

| Stage | Name | Living tree | Charred snag | Mossy boulder | Obsidian rock |
|---:|---|---|---|---|---|
| 0 | Intact | 5 canopy lumps, full green | Full trunk, 5 branches | Smooth, one moss cap | Faceted, faint streaks |
| 1 | Cracked | Top lump gone, bare branch shows, canopy shifts toward `earth.leafOlive`, trunk crack, a few fallen leaves | Shorter trunk, 4 branches, ember crack in the trunk | One ink crack | Streaks flare brighter, one ember crack |
| 2 | Nearly broken | 2 small lumps, canopy toward `earth.hayGold`, more leaves | Splintered trunk top, 2 stubby branches, 2 ember cracks | 3 cracks and a chipped corner showing a dark core | 3 bright ember cracks and a chipped corner |
| 3 | Broken remnant (**Proposal**) | Stump with rings and leaf litter | Charred stump, one ember crack | Three small rubble stones | Three obsidian shards |

Rules: damage reads from shape change first (fewer lumps, chips), then color; cracks are 1.3 px minimum (survives 0.85 scale); a stage change is an instant swap plus a 120 ms puff in the juice budget (README 10), never a fade that hides the hitbox.

![Stage 2 (nearly broken), gun phase, tier 16 finale](img/arena-gun-tier16-finale.png)

### 3.3 Collision rect vs art overhang

| Kind | Art vs rect | Rule |
|---|---|---|
| Wall | Exactly the rect, with a darker 8 px front face at the bottom (3/4 view) | Never overhangs (outline stroke only, about 1 px); walls bounce bullets, the art must match the hitbox exactly |
| Tree | Trunk base sits 4 px above the rect bottom; living canopy overhangs the rect top by about 7 px, charred snag by about 3 px | Overhang only upward (README 8 cap 12 px); never sideways beyond the outline; collision stays the full rect |
| Rock | Boulder blob inset 1.5 px; obsidian polygon inset more (vertices at 78% to 98% of the radius) | No overhang; the rock silhouette is the hitbox |
| Shadow | Flat ellipse (walls: offset rect) offset down-right, ink at about 11% x 3 layers; length 1.0 in chess, 1.8 in gun | Only the shadow leaves the rect: at most about 8 px to the bottom and right (measured over all kinds, stages and both halves) |

Check with the mock's "Collision rects" toggle: dashed `parchment` rects are the real hitboxes.

### 3.4 Depth sorting

| Rule | Detail |
|---|---|
| Key | Screen-space bottom edge: `y + h` for covers, feet `y` for characters. Sort ascending, draw in order (stable, ties draw the character last) |
| Why | A character just above a tree is hidden by the canopy overhang (it is "behind"); one below it is drawn over the trunk |
| Mock proof | A rook and a pawn stand just north of a living tree and a snag; the canopy covers their feet |
| Rotated view | Sort in screen space after the 180 degree view transform, never in world space |

## 4. Props and ambient life

Props are rank 4: no outline, never team-colored, slow ambient motion only. This section is the spec for the game PR; the arena mock (kept small) does not render props or ambient life yet, only the grade, darkening and finale. Positions are seeded and mirrored through the center (fair), placed outside every cover rect and base square.

| Prop | Phase | Count | Look | Budget |
|---|---|---:|---|---|
| Mushroom clusters | Both. Dull caps in chess; glowing at dusk (`earth.hayGold` glow in the earthy half, `blight.moltenOrange` in the dark half) | 18 clusters x 3 caps | Tone-on-tone caps, 4 to 7 px, glow radius 26 px at 20% to 34% pulsing, period 4 s | Glow only in the gun phase; static positions |
| Fireflies | Chess only | 28 | `earth.hayGold` dot with 9 px radial glow, drifts about 14 x 10 px, pulse period 4.8 s | Opacity at most 0.25 (README 3); skipped when the finale is on |
| Low fog | Gun only | 9 soft ellipses | Stretched radial gradient, dusk mixed with `parchment` at 10%, drifts 9 px/s | Bottom half of the arena only |
| Drifting ash | King finale only | 60 flecks | 2 x 1.6 px `parchment` at 20%, drifts toward the forest corner | Reuses the ground's wind direction |
| Fallen leaves, ash rings, rubble | Damage stages | 3 to 8 per cover | Tone-on-tone with the cover | Baked into the cover cache |

| Budget (**Proposal**) | Value |
|---|---|
| Live ambient items per frame | 28 fireflies or 60 ash plus 9 fog ellipses (under 100); well below the 200 particle cap in README 10 |
| Ambient alpha near play space | At most 0.25; never above the bullet value band |
| Reduced motion | `prefers-reduced-motion`: ambient frozen at a fixed time, no pulsing vignette (the mock freezes its clock) |
| Props on the arena edge | None clipped by the edge; scatter keeps clear of both base squares (90 px) |

![Gun phase at highest tier 12](img/arena-gun-tier12.png)

## 5. Lighting and mood

Light is fixed in screen space: key light top-left, shade bands lower-right, shadows fall down-right (README 7). Mood is a stack of overlays over the arena, below the HUD. All numbers are **Proposals** to tune in playtests; they refine the README mood-arc table. The mock renders the grade, darkening, finale and shadow length; fog and ambient rows are spec only.

### 5.1 Per-phase grade

| Layer (draw order) | Chess: golden hour | Gun: uncanny dusk |
|---|---|---|
| Fog (spec) | None | 9 low ellipses at 10% |
| Grade | `earth.hayGold`, `soft-light`, 0.25 | Dusk (a blue-violet toward `blight.charredGray`), `multiply`, 0.20 |
| Vignette | `earth.soilBrown` at 0.15 on the edges | None |
| Shadows | Length 1.0 | Length 1.8 ("long shadows") |
| Ambient (spec) | Fireflies | Mushroom glow, fog |

The dusk hue is the palette token `mood.dusk` (blue-violet, E5 adopted).

### 5.2 Tier darkening and finale

| Highest tier | 1 | 4 | 8 | 12 | 15 | 16 |
|---|---:|---:|---:|---:|---:|---:|
| `blight.ashBlack` multiply opacity | 0 | 0.06 | 0.15 | 0.24 | 0.30 | 0.32 (cap) |

Same curve as README 6, linear between steps (`tierDarken` in `mood.ts`). README 6 says characters, projectiles and VFX take half the darkening. The mock simply darkens everything; in the game give characters the half-lift in their own pass (pre-brightened colors). Do not use `ctx.filter` for it (section 6), and do not redraw them over covers or a canopy stops hiding feet.

| Finale (tier 16, gun phase) | Value |
|---|---|
| Sky/world grade | `blight.emberRed`, `overlay`, 0.30 |
| Vignette | `blight.emberRed`, opacity `0.25 + 0.20 * pulse`, 1 Hz sine, so 0.25 to 0.45 |
| Ambient (spec) | Fireflies off, 60 ash flecks drifting down-left |
| Mushrooms | Keep glowing |

| Measured finding | Consequence |
|---|---|
| Finale overlay applied over characters turns the green P1 king red-brown in the mock | **Proposal**: draw the finale `overlay` below the character pass (like the darkening), keep only the vignette above; otherwise team identification ([README 4](README.md#4-team-identification-beyond-hue)) fails at the climax |
| Gun phase at tier 12 stays readable: cover outlines and projectiles' value band remain above the ground | Cap 0.32 holds; re-check once real projectiles exist |

![Finale: tier 16, gun phase](img/arena-gun-tier16-finale.png)

### 5.3 Readability measurements (luminance Y, contrast `(Y1 + 0.05) / (Y2 + 0.05)`)

Computed from the mock's tokens (no mood tint). README 3 targets: cover vs ground at least 1.3:1; character body vs ground at least 1.8:1; ink outline carries the rest.

| Pair | Ratio | Verdict |
|---|---:|---|
| Living canopy (lit) vs deep earthy ground | 1.81 | Pass |
| Living canopy (lit) vs mid meadow | 1.34 | Pass |
| Stone wall top vs meadow / vs dark ground | 1.41 / 4.36 | Pass |
| Mossy boulder vs meadow | 1.50 | Pass |
| Charred snag vs ash ground | 1.34 | Pass (barely) |
| Obsidian rock vs ash ground / vs the burning front | 1.29 / 1.07 | Fails at the front: carried by outline and ember streaks |
| `team.p1.base` vs mid meadow | 1.62 | Below 1.8 |
| `team.p2.base` vs mid meadow | 1.06 | Fails; outline (3:1) and contact shadow carry it |
| `team.p2.base` vs ash ground | 2.63 | Pass |

The last rows are a **Discovery** for the character chapter: team fills nearly vanish on the opposite half's ground. Options (owner decision, section 8): a value rim on the character, a subtle lighter pool under characters, or accept the outline. The ground cannot fix it alone without leaving its band.

## 6. Performance

| What | When | Cost (headless Chromium, software raster) |
|---|---|---|
| Ground (field, strokes, ash, base pads) | Once per session into one offscreen 1600x800 canvas; per frame only `drawImage` | About 40 ms to bake |
| Cover art (36 canvases, size `w + 48` by `h + 48`) | Re-baked only when the damage stage or the shadow length (phase) changes | Under 5 ms for all 36 |
| Grade, darkening, vignette, finale (3 full-canvas blends at most); in the game also mushrooms, fog, ash, fireflies | Per frame (they animate or depend on tier) | Counted in the frame cost below; props are not in the mock, so not measured |
| Characters | Per frame, depth sorted (animated) | 4 in the mock; included in the frame cost below |
| Whole mock frame | Per frame | About 3 to 8 ms measured with a forced flush (`getImageData` after each frame); 60 fps |

Rules:

- Cache key for cover art: `kind + half + stage + shadow length + id` (seed implied by the id). The ground key is the ground seed.
- No `ctx.filter` in the frame loop: a `brightness()` filter on four characters cost about 340 ms per frame in software raster. Pre-lift the colors instead.
- Full-canvas blend overlays (`soft-light`, `multiply`, `overlay`) are 1 call each; keep the stack to 3 per frame (grade, darkening, finale).
- Draw in design units (1600x800) and let the host scale; DPR-aware canvas in game (README 13).
- Ground and cover bakes are pure functions of `(seed, palette)` so a dev change to the palette rebuilds them.

## 7. Environment review checklist

- [ ] Ground stays inside its value band and under 1.3:1 local contrast; no hue from `team.*`; sparks under 2 px
- [ ] Both halves are exactly point-symmetric: field antisymmetric, cover `id` and `id + 18` get opposite halves
- [ ] Cover reads at 0.85 scale: outline about half character weight, cracks at least 1.3 px, 3 stages plus remnant
- [ ] Every cover's art fits its rect (walls and rocks exactly; trees at most 12 px overhang upward)
- [ ] Depth sorted by bottom edge in screen space; checked in the rotated view too
- [ ] Light top-left and shadows down-right in both views; art never rotates with the view
- [ ] Props: no outline, no team color, ambient at most 0.25, honors reduced motion
- [ ] Mood: golden-hour vs dusk readable, tier 16 cap holds, characters keep their team color in the finale
- [ ] Static art cached offscreen; no `ctx.filter` or per-frame allocation in the loop
- [ ] `/?target=arena` renders the real `COVERS` with the production draw code and the screenshots are current

## 8. Open decisions (this chapter)

Owner decides; accepted items move to DESIGN.md with its decision log. These extend README section 15.

| # | Proposal | Section | Needs |
|---:|---|---|---|
| E1 | Name the zones (Base Court, West Ruins, Center Rocks, North Grove, South Scree, Plains) and close the DESIGN section 10 "zones" item | 1 | Owner |
| E2 | One shared ground seed; half of each cover decided by the sign of the vitality field at its center | 2, 3.1 | Owner, then game PR |
| E3 | Stage 3 broken remnant art (stump, rubble) instead of removing broken cover entirely | 3.2 | Owner |
| E4 | Per-phase grade, shadow length (1.0 vs 1.8), firefly/mushroom/fog counts | 4, 5.1 | Adopted as written for the gun phase in game (fog, ash; mushrooms and fireflies not drawn yet); tune in playtest |
| E5 | Add `mood.dusk` (blue-violet) token to `types/palette.ts` | 5.1 | Adopted |
| E6 | Finale overlay below characters; vignette above | 5.2 | Adopted (in game) |
| E7 | Character vs opposite-half ground contrast (team fills as low as 1.06:1): rim, ground pool, or accept outline | 5.3 | Character chapter |
| E8 | Buried 16 x 8 board nod in the ground (default off in game) | 2 | Owner |
