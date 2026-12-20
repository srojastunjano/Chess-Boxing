# Chess-Boxing Art Bible

Core chapter: the rules every piece of art in the game follows. [DESIGN.md](../../DESIGN.md) section 8 is the source of truth for game-visual decisions; this bible turns it into working rules and never contradicts it. Anything new is labelled **Proposal** and collected in [Open decisions](#15-open-decisions).

## 1. Purpose and how to use

| Chapter | Covers | Status |
|---|---|---|
| [README.md](README.md) | Style, readability, color, line, scale, animation, VFX, accessibility, pipeline (this file) | here, in review (#21) |
| [characters.md](characters.md) | Six pieces, faces, poses, team variants | in review (#22) |
| [environment.md](environment.md) | Terrain, blight blend, cover, props, mood | in review (#26) |
| [weapons.md](weapons.md) | 16 weapon sprites, projectiles, muzzle flashes, hit splats | in review (#24) |
| [ui.md](ui.md) | HUD, panels, banners, screens, typography | in review (#23) |

Rules in a chapter win over this file only for their own subject, and only if they stay inside the pillars and readability hierarchy below.

### Visual targets (dev only)

Visual targets are live reference pages, one per subject, rendered with the real draw code. They exist only in dev builds (tree-shaken from production).

```
npm run dev
open http://localhost:5173/?target=          # index of all targets
open http://localhost:5173/?target=palette   # one target
```

| Target | URL | Page file | Shows | PR |
|---|---|---|---|---|
| `palette` | `/?target=palette` | `frontend/src/dev/targets/pages/Palette.tsx` | Every palette token, value (luminance) strip, team ID under color-blindness | #21 |
| `characters` | `/?target=characters` | `pages/Characters.tsx` | Character sheet: six pieces, faces, poses, team variants | #22 |
| `arena` | `/?target=arena` | `pages/Arena.tsx` | Arena mock: real covers, phase, tier, damage, rotate | #25 (on #26) |
| `weapons` | `/?target=weapons` | `pages/Weapons.tsx` | 16 weapon sprites, projectiles, flashes, splats | #24 |
| `hud` | `/?target=hud` | `pages/Hud.tsx` | HUD mock | #23 |
| `screens` | `/?target=screens` | `pages/Screens.tsx` | Screens mock: lobby, victory and other screens | #23 |

To add a target, add `frontend/src/dev/targets/pages/<Name>.tsx` exporting `default function <Name>Target()` and `export const title`. The page name is the lowercased file name (`Weapons.tsx` is `?target=weapons`). There is no registry. For a fixed design canvas (e.g. the 1600x800 arena) wrap content in `DesignCanvas` from `TargetHost.tsx`. Save screenshots as `docs/art/img/<target>-*.png`.

The character kit has its own gallery at `/?gallery` (see `frontend/src/dev/Gallery.tsx`).

## 2. Style pillars

Base style: [DESIGN.md 8, Style and pipeline](../../DESIGN.md#style-and-pipeline). Adventure-Time-*style* storybook fantasy; the style only, never its characters.

| Pillar | Do | Don't |
|---|---|---|
| **Storybook warmth** | Warm parchment/wood/hay-gold lights, thick ink outlines, flat fills with one shade band, slightly wobbly hand-painted edges | Pure white or pure black, glossy gradients, photoreal texture, hard CG lighting |
| **Readable chaos** | Gun phase is busy but every moving threat is read at a glance: characters and projectiles pop, ground recedes | Detail or contrast on the ground that competes with bullets; decoration the same value as a character |
| **Squash-and-stretch comedy** | Every state change (hop, hit, kill, reload) has anticipation, overshoot and settle; faces react ([DESIGN 8, Characters](../../DESIGN.md#characters)) | Rigid, uniform motion; squash that changes volume; comedy that delays input or hides the hitbox |
| **Uncanny but never scary** | Dusk fog, glowing mushrooms, long shadows, a slightly too-wide grin | Gore, realistic blood, jump-scare flashes, dark enough to lose cover shapes |

## 3. Arena readability hierarchy

Rank decides who gets contrast, saturation and outline. A lower layer never out-shouts a higher one.

| Rank | Layer | Outline | Contrast and saturation | Motion |
|---:|---|---|---|---|
| 1 | Characters | Full ink outline | Highest local contrast; team color at full saturation | Animated |
| 2 | Projectiles, VFX, pickups | Full ink outline (projectiles, pickups); VFX use a bright core and a dark rim, no outline | High; brighter than anything behind them | Animated |
| 3 | Interactive cover (walls, trees, rocks) | Thinner ink outline (about half the character weight), **Proposal** | Medium; shape language readable at a glance | Static, damage states |
| 4 | Props (mushrooms, grass tufts, bones, ash) | None, or a tone-on-tone edge | Low; never team-colored | Slow ambient only |
| 5 | Ground | None | Lowest contrast and saturation | Static (offscreen-cached) |

Concrete rules (the numeric targets are **Proposals**, measured in luminance Y, 0..1, as the Palette target shows):

- **Ground band**: Y 0.06 to 0.30, saturation reduced versus the same token on a character. Local ground contrast (adjacent pixels, excluding the blight blend) stays under 1.3:1.
- **Character vs ground**: at least 1.8:1 contrast between a character's body fill and the ground under it, in both halves of the map. The ink outline guarantees a minimum of 3:1 against any ground.
- **Projectile vs ground**: bullet core is the lightest or most saturated thing in its neighbourhood; at least 3:1 against the ground band.
- **Cover vs ground**: at least 1.3:1, with the outline carrying the rest. Cover must stay legible under the darkest mood tint.
- Only characters, projectiles and pickups get the full-weight outline; everything else is quieter by design.
- Ambient motion (fireflies, drifting ash) never crosses the bullet value band and stays under 25% opacity near the play space.

## 4. Team identification beyond hue

Problem: forest green (P1) vs ember red (P2) is the classic deuteranopia/protanopia confusion. Hue alone is not a safe team cue. The Palette target (`?target=palette`) simulates it.

![Palette target: swatches, luminance strip, team ID under deuteranopia](img/palette.png)

All of this section is a **Proposal**. It needs a follow-up in the character kit (`frontend/src/art/`), tracked in [Open decisions](#15-open-decisions).

| Cue | Forest (P1) | Ember (P2) | Notes |
|---|---|---|---|
| Value | Darker body (`team.p1.base`) with light `team.p1.highlight` rim | Lighter, warmer body (`team.p2.base`) with `team.p2.highlight` | Current tokens already differ (Y about 0.09 vs 0.16, 1.5:1); target at least 2:1 on the main fill |
| Shape motif | Rounded leaf-shaped hood/cap, curled leaf tip | Angular horn or flame notches on cap/crown, zig-zag hem | Visible in the silhouette, not just in the interior |
| Outline/rim | Soft light rim on the lit edge | Hard orange-hot rim on the lit edge | Never team-tint the face or skin ([DESIGN 8, Teams](../../DESIGN.md#teams-and-map-art)) |
| Position | Starts bottom-left, own view always bottom-left | Starts top-right | Context cue only; not sufficient alone |

Acceptance test: with the deuteranopia and grayscale filters on in the Palette target, a viewer can name the team of every piece at 64 px height without the color.

## 5. Shape language

| Shape | Means | Used for | Examples |
|---|---|---|---|
| Round, soft, bulbous | Friendly, living, forest | P1 characters, living trees, moss boulders, mushrooms | Leaf hood, round canopy, rounded caps |
| Angular, notched, spiky | Hostile, blight, ember | P2 characters, charred snags, obsidian rocks, flames | Horn notches, jagged crown, zig-zag hem |
| Rectangular, blocky, weathered | Ancient, neutral, indestructible | Stone ruin walls, bounce surfaces, panel frames | Broken wall segments, chunky signs |

- Silhouette test: every piece type, weapon and cover kind is identifiable from a solid black silhouette.
- Mix shapes only to tell a story (e.g. a blighted tree is a round canopy with angular dead branches). Blight halves blend gradually ([DESIGN 8, Teams and map art](../../DESIGN.md#teams-and-map-art)); wall shapes stay rectangular on both halves.
- Collision stays axis-aligned rects/circles ([DESIGN 7](../../DESIGN.md#7-map)); the organic look is rendering only, and art must never mislead about the hitbox.

## 6. Color

Palette source of truth: [`types/palette.ts`](../../types/palette.ts) and the token table in [DESIGN 8, Palette](../../DESIGN.md#palette). Reference tokens by name (`team.p1.base`, `earth.moss`); never restate or hardcode hex in art code or docs.

| Layer | Tokens | Value band (Y, **Proposal**) | Saturation budget (**Proposal**) |
|---|---|---|---|
| Ink and text | `ink` | below 0.03 | n/a |
| Ground, earthy half | `earth.moss`, `earth.leafOlive`, `earth.soilBrown` | 0.08 to 0.30 | Medium, desaturate about 20% |
| Ground, dark half | `blight.ashBlack`, `blight.charredGray` | 0.01 to 0.08 | Low |
| Cover | Tokens above plus `wood`, `woodShade` | 0.06 to 0.35 | Medium |
| Characters | `team.*`, `skin`, `skinShade` | 0.08 to 0.80 (face brightest) | Highest on the scene |
| Projectiles, VFX | `earth.hayGold`, `blight.moltenOrange`, `parchment` | 0.30 to 1.0 | High |
| UI panels | `parchment`, `wood` | panel 0.6+; frame under 0.15 | Medium |

Rules:

- Skin is never team-tinted. Face and hands use `skin` and `skinShade` only.
- One shade band per shape (`shade` token) and at most one highlight accent; no gradients except soft shadows and mood overlays.
- Saturation budget: at any time at most one fully saturated hue family per screen region outside characters and projectiles; the ground never uses `team.*` or `blight.moltenOrange` at full strength.
- Check new colors with the Palette target: luminance strip first, hue second.

### Mood-arc tints

[DESIGN 8, Mood arc](../../DESIGN.md#mood-arc) as concrete overlays, drawn over the whole arena (below the HUD). All numbers are **Proposals** to tune in playtests (DESIGN section 10 already lists the curve and cap as open).

| State | Overlay color token | Blend | Opacity | Extras |
|---|---|---|---:|---|
| Chess phase | `earth.hayGold` | soft-light | 0.25 | Fireflies, warm vignette 0.15 |
| Gun phase | `blight.charredGray` toned toward blue-violet dusk | multiply | 0.20 | Low fog band, long shadows, glowing mushrooms |
| King/knife finale | `blight.emberRed` | overlay | 0.30 | Pulsing vignette 0.25 to 0.45 at about 1 Hz, drifting ash |

Tier darkening: a global multiply overlay of `blight.ashBlack`, driven by the highest tier either player has reached, smooth between steps and capped so cover and projectiles stay readable (section 3 ground/cover ratios still hold at the cap).

| Highest tier | Darken (opacity) |
|---:|---:|
| 1 | 0 |
| 4 | 0.06 |
| 8 | 0.15 |
| 12 | 0.24 |
| 15 | 0.30 |
| 16 | 0.32 (cap; finale tint takes over) |

Characters, projectiles and VFX are drawn above the darkening overlay at a reduced darken (half the opacity) so they keep rank 1 and 2 contrast.

## 7. Line and form

| Rule | Value |
|---|---|
| Outline weight | `lw = max(size * 0.04, 1.4)` px at character height `size` (as `drawCharacter.ts`); cover about `0.5 * lw`, **Proposal** |
| Outline color | `ink`; never pure black |
| Fill | Flat, one shade band, one highlight; rubber-hose limbs with a slight bow |
| Wobble | Seeded hash only (`hash()` in `shapes.ts`); amplitude scales with part size; the same input always draws the same pixels |
| Corner style | Round joins and caps on everything hand-drawn |

Light (**Proposal**): key light from the **top-left**. Shade bands sit on the lower-right of forms; highlights on the upper-left edge. Soft drop shadows fall down-right, a flat ellipse offset about 0.06 * `size` right. Every character has a contact shadow ellipse on the ground (kit: `drawShadow`, shrinks and fades as the character lifts). Shadows are `ink` at 25 to 35% opacity, never team-tinted. Because each client rotates the view 180 degrees ([DESIGN 8, Teams](../../DESIGN.md#teams-and-map-art)), light direction is fixed in screen space, not in world space.

## 8. Scale and units

Source: [`types/arena.ts`](../../types/arena.ts). Draw in arena pixels; the whole arena is scaled to the viewport, so art is authored for 1600x800.

| Constant | Value | Art consequence |
|---|---:|---|
| `ARENA_WIDTH` x `ARENA_HEIGHT` | 1600 x 800 | Design canvas; shown at 1366x768 it scales to about 0.85 |
| `PLAYER_RADIUS` | 16 | Collision circle (32 px wide) |
| `SAFE_ZONE` | 40 | Base corner square; base art sits within it |

| Item | Target (**Proposal**) | Rationale |
|---|---|---|
| Character sprite height | 56 px (pawn) up to about 72 px (king), incl. hat | About 1.75 to 2.25 times collision diameter; face and gun readable, hitbox forgiving |
| Character feet vs collision | Feet/contact shadow center = collision center | Depth sort by y; shots appear to hit what you see |
| Sprite visual width | about 1.2x collision diameter at rest | Squash may exceed this briefly |
| Weapon length (in hand) | 14 px (knife) to 44 px (bazooka, sniper) | Longer weapons never exceed about 0.8x character height |
| Projectile core size | 5 to 8 px (pellets, SMG) up to 16 px (bazooka shell) | Always at least 5 px at 1366x768 after scaling |
| Minimum readable detail | 2 px lines after scaling (about 2.4 px authored), no feature smaller than 3 px | Scale at 1366x768 is about 0.85; outlines and eyes must survive it |
| Cover | Sized from `COVERS` rects; art may overhang the rect by up to 12 px upward (canopy) | Overhang is visual only; stays out of the character depth lane |

Check every new asset at 1366x768 (browser window scaled), not just at design size.

## 9. Animation principles

Squash-and-stretch is volume preserving: height scale `sy`, width scale `1 / sy` (`volumePose` in `pose.ts`). Keyframes use smoothstep easing. Motion is a pure function of time and a seed, never of frame count.

| Motion | Anticipation | Action | Settle | Notes |
|---|---:|---:|---:|---|
| Idle breathe | n/a | 3200 ms loop | n/a | squash about 2 to 3%, desynced by seed; blink about 130 ms every 3.4 to 5.4 s |
| Hop (chess move) | about 120 ms (squash 0.78) | about 350 ms air, stretch 1.15, lift 0.2 * size | about 150 ms (landing squash 0.82) | One hop per move |
| Hit | about 0 (immediate) | about 80 ms squish (0.70) | about 250 ms | Sharp in, slow out; wince face under 0.9 progress |
| Kill/capture | about 100 ms | about 200 ms | about 300 ms | Victim flattens in a poof; killer small grin hop |
| Reload fumble | about 80 ms | 300 ms to full reload time | about 100 ms | Fumble face; no loop that obscures the gun |
| Banner/UI pop | 0 | about 200 ms overshoot (1.1x) | about 120 ms | |

Timings in the Hop and Hit rows come from `pose.ts`; the rest are **Proposals**. Rules:

- Anticipation before action, overshoot before settle; nothing starts or stops linearly.
- Looping states (idle, glow, drift) are seamless, have no hard cut, and run slow enough (period above 1.5 s) not to compete with bullets.
- Gameplay never waits on a decorative animation; hit and shot response begins on the same frame as the event.
- Animation never moves the collision circle or the position of a firing muzzle.

## 10. VFX and juice budget

Intensity scales with damage, from [DESIGN 8, Weapons and effects](../../DESIGN.md#weapons-and-effects) (subtle at low damage). Weapon damage ranges from 8 (SMG) to 60 (bazooka); the knife is an instant kill ([DESIGN 5](../../DESIGN.md#5-weapons)).

| Damage | Hit squash | Flash | Splat | Shake (**Proposal**) | Damage number |
|---|---|---|---|---|---|
| 8 to 15 | light (about 0.85) | 1 frame, small | small | none | small |
| 20 to 25 | medium (0.75) | 2 frames | medium | 2 px, 80 ms | medium |
| 35 to 40 | strong (0.70) | 3 frames | large | 4 px, 120 ms | large |
| 60 / kill | max (0.65) | 4 frames + ring | splash, ink burst | 6 px, 180 ms | huge, pops |

Budget rules (**Proposals**):

- **Screen shake cap**: 6 px peak, 200 ms, decays by easing; effects do not stack above the cap. Only the local player's damage events and nearby explosions shake.
- **Particle cap**: 200 live particles; one-shot effects are pooled; none live longer than 1 s except ash and fog.
- **Flash cap**: no full-screen white flash; screen tints stay under 0.25 opacity and 3 frames.
- **Reduced motion**: with `prefers-reduced-motion: reduce`, shake is off, flashes are halved in length and opacity, ambient loops (fireflies, ash) slow or freeze, squash amplitude is halved. Information is never carried by shake alone.
- VFX never cover a character's face or the cursor/aim line at their brightest frame.

## 11. Typography and UI quick rules

Full UI rules go in [ui.md](ui.md). Source: [DESIGN 8, Style and pipeline](../../DESIGN.md#style-and-pipeline).

| Use | Face | Min size (**Proposal**) | Notes |
|---|---|---:|---|
| Headings, banners, HUD numbers | Luckiest Guy | 20 px | Display only; never paragraphs; use ink text-shadow for contrast |
| Body, clocks, move list, labels | Nunito 400/700/800 | 14 px (12 px for tertiary) | Weight 700+ below 16 px |
| In-arena damage numbers | Luckiest Guy | 16 px at design size | Must stay at least 12 px after scaling |

- Text contrast at least 4.5:1 (3:1 for 24 px+ display text) against its panel; `ink` on `parchment` is about 12.8:1.
- Panels are painted wood/parchment signs with thick ink outlines ([DESIGN 8](../../DESIGN.md#style-and-pipeline)); text never sits directly on busy art.
- Do not use color alone for state (HP low, reloading, check): pair with an icon, shape or text.

## 12. Accessibility checklist

- [ ] Teams distinguishable with deuteranopia, protanopia and grayscale filters (section 4)
- [ ] Projectiles at least 3:1 against the ground under every mood tint and the tier-16 cap
- [ ] Text at least 4.5:1 (3:1 large) and minimum sizes met after scaling to 1366x768
- [ ] No information carried by color or shake alone
- [ ] `prefers-reduced-motion` honored (section 10)
- [ ] No flash above 3 per second and none full-screen; no strobing
- [ ] Hit boxes unambiguous: no art that visually implies a different collision shape
- [ ] Interactive controls have visible focus and at least 32 px targets (desktop pointer)

## 13. Procedural pipeline conventions

All art is code ([DESIGN 8](../../DESIGN.md#style-and-pipeline)): no image assets; fonts are the only external files.

| Convention | Rule |
|---|---|
| Signature | Pure, deterministic `drawX(ctx, ..., palette)`: same inputs, same pixels. No `Math.random`, no `Date.now`, no hidden state; time and seed are parameters |
| Palette | Pass palette tokens in from `types/palette.ts`; no hardcoded hex |
| Randomness | Seeded `hash()` (see `shapes.ts`); a per-asset seed constant |
| Caching | Static art (terrain, cover, panels) is rendered once to an offscreen canvas and blitted; animated art (characters, projectiles) draws per frame. Cache key includes size, palette and seed |
| Resolution | DPR-aware; draw in design units and scale the context |
| Naming | Files `art/<subject>.ts`; functions `drawPawn`, `drawCover`, `drawProjectile`; React wrappers `<Subject>Canvas` |
| Shared | One draw function serves arena, HUD and screens ([DESIGN 8](../../DESIGN.md#style-and-pipeline)) |
| Tests | Pure logic (poses, easing, seeds) has unit tests; draw code is checked by its visual target |

How a target graduates into game code:

1. Prototype the draw function in `frontend/src/art/` and show it in a `pages/<Name>.tsx` target next to the real kit.
2. Review the target against [Art review checklist](#14-art-review-checklist) and update the chapter and screenshot.
3. Wire the same function into the game (arena, HUD or screen) in its own PR ([DESIGN 8, Implementation order](../../DESIGN.md#implementation-order)).
4. Keep the target as the living reference; it must keep rendering with the production draw code.

## 14. Art review checklist

- [ ] Fits a style pillar and the readability rank of its layer (sections 2 and 3)
- [ ] Silhouette identifiable in solid black; shape language correct (section 5)
- [ ] Colors are palette tokens, inside the layer's value band; skin untinted (section 6)
- [ ] Outline and light follow section 7
- [ ] Size matches section 8 and survives 1366x768
- [ ] Animation has anticipation/settle; volume preserved (section 9)
- [ ] Effects within the juice budget; reduced motion handled (section 10)
- [ ] Deterministic and cached where static; no image assets (section 13)
- [ ] Team ID passes the grayscale and deuteranopia check (section 4)
- [ ] Visual target page and screenshot added or updated

## 15. Open decisions

Everything below is a **Proposal**: it is not yet in DESIGN.md. Owner decides; accepted items move to DESIGN.md (and its decision log) in the same change.

| # | Proposal | Section | Needs |
|---:|---|---|---|
| 1 | Add redundant team cues: value gap of at least 2:1 on main fill, rounded leaf vs angular horn shape motifs, rim style | 4 | **Adopted** and implemented in the character kit (`frontend/src/art/`), see [characters.md](characters.md#4-team-identity) |
| 2 | Value bands and local-contrast ratios per layer | 3, 6 | Playtest tuning |
| 3 | Mood overlay blend modes, colors and opacities per phase | 6 | Owner and playtest (DESIGN section 10) |
| 4 | Tier-darkening curve and cap (0 to 0.32) | 6 | Owner and playtest (DESIGN section 10) |
| 5 | Key light top-left, down-right soft shadows, contact ellipse everywhere | 7 | Owner |
| 6 | Sprite height 56 to 72 px vs `PLAYER_RADIUS` 16; weapon and projectile size ranges | 8 | Character and weapons chapters |
| 7 | Animation timing table beyond hop/hit (kill, reload, banner) | 9 | Weapons/UI chapters |
| 8 | Damage-to-juice table, shake cap 6 px, particle cap 200 | 10 | Playtest |
| 9 | Reduced-motion behavior and minimum type sizes | 10, 11 | Owner |
| 10 | Thinner outline on cover (about half character weight) | 3, 7 | Environment chapter |

Each chapter keeps its own Open decisions list; decide those there:

- [Characters](characters.md#9-open-decisions)
- [Environment](environment.md#8-open-decisions-this-chapter)
- [Weapons](weapons.md#10-open-decisions)
- [UI](ui.md#10-open-decisions)

## Cross-cutting findings

Problems found while building the chapters. Details are in the linked chapter.

- Forest and ember body fills are too close in value (Y 0.087 vs 0.161, 1.5:1): [section 4](#4-team-identification-beyond-hue), [characters.md](characters.md).
- Pieces on `board.dark` and the existing `.phase-timer` fail contrast: [ui.md](ui.md#10-open-decisions).
- Character vs opposite-half ground contrast is below target (as low as 1.06:1), and the king-tier finale overlay tints P1: [environment.md E6/E7](environment.md#8-open-decisions-this-chapter).
- Pump Shotgun pellets: DESIGN.md section 5 says projectile, `types/weapons.ts` has 5 pellets on a 0.35 rad fan: [weapons.md](weapons.md#10-open-decisions).
- Tracer visual start (muzzle, up to 44 px) differs from the server spawn position: [weapons.md](weapons.md#10-open-decisions).
