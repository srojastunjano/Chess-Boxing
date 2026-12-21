# Chess-Boxing Design

**This file is the source of truth for game design.**

- Any agent that makes or receives a design decision MUST update this file in the same change that implements (or records) the decision.
- When DESIGN.md and the code disagree, DESIGN.md wins, unless the user says otherwise.
- Terminology lives in [GLOSSARY.md](GLOSSARY.md). If a term there conflicts with this file, this file wins.

## Contents

1. [Match structure](#1-match-structure)
2. [Gun phase: style and controls](#2-gun-phase-style-and-controls)
3. [Progression](#3-progression)
4. [Health and damage](#4-health-and-damage)
5. [Weapons](#5-weapons)
6. [Projectiles and netcode](#6-projectiles-and-netcode)
7. [Map](#7-map)
8. [Visual design](#8-visual-design)
9. [Process](#9-process)
10. [Open questions / to tune](#10-open-questions--to-tune)
11. [Decision log](#11-decision-log)

## 1. Match structure

Unchanged by the gun-game redesign.

- 1v1 match alternating phases: 3-minute chess phase, 3-minute gun phase, repeat.
- Chess: rapid 15+10, server-authoritative clocks. Chess is paused during gun phases.
- Gun game: frozen during chess phases; resumes in gun phases.
- The match ends on checkmate, chess timeout, knife kill, or forfeit.
- Stalemate ends the game; the winner is decided by gun-game kill count.
- Win priority: checkmate > timeout > knife kill > stalemate.
- Room codes identify a match. Rejoin grace period is 30 s after disconnect (then forfeit).
- Sessions are in-memory (no database). Transport is WebSocket. The server is authoritative.
- Gun state is broadcast on a 60 Hz tick.
- Chess and the gun game do not affect each other. Their only link is the stalemate tiebreak (decided by gun kill count). A match is won by checkmate or by a knife kill; chess timeout and stalemate rules are unchanged.
- Transparency: the opponent's gun stats are visible during the chess phase; the opponent's chess clock is visible during the gun phase.

## 2. Gun phase: style and controls

- Gameplay style is based on battledudes.io: a top-down 2D shooter.
- Controls: WASD to move, mouse to aim, left click to fire, R to reload.
- No vehicles.
- Theme: chess. Players start as a pawn and climb to king.

## 3. Progression

- 16 tiers, one weapon each, no repeats.
- Tiers map one-to-one to the chess pieces on a side: 8 pawns, 2 knights, 2 bishops, 2 rooks, 1 queen, 1 king.
- Each kill advances one tier.
- Tier and kill count persist across phases and respawns.
- Player skin = the current tier's piece.
- No stat changes between tiers other than the weapon.
- A knife (king tier) kill ends the whole match.

## 4. Health and damage

- Players have 100 HP.
- Each projectile hit subtracts the weapon's damage.
- At 0 HP the player dies and respawns at their base with full HP, keeping tier and kills.
- Knife: instant kill. Requires melee range and facing the target.

### Firing and reloading

- Fire rate, magazine size and reload time are per weapon (`types/weapons.ts`) and enforced by the server. Shots that come faster than the weapon's fire interval, during a reload, or with an empty magazine are ignored.
- Each accepted shot uses one round. Pressing R starts a reload, unless the magazine is already full or a reload is under way. The knife has no magazine and never reloads.
- An empty magazine reloads automatically (see section 10).
- Moving up a tier gives the new weapon a full magazine and cancels any reload. Respawning gives a full magazine too.

## 5. Weapons

Tone: cartoonish/comical, inspired by bouncing/ricochet 2D shooters (e.g. Ricochet Rodeo, Militia).

| Tier | Piece  | Weapon                | Damage          | Behavior                                         |
|-----:|--------|-----------------------|-----------------|--------------------------------------------------|
| 1    | pawn   | Pistol                | 10              | Standard projectile                              |
| 2    | pawn   | Revolver              | 12              | 6-round cylinder, reloads more often             |
| 3    | pawn   | Boing Blaster         | 8               | The ONLY weapon that bounces off walls           |
| 4    | pawn   | Boomerang Gun         | 10              | Rounds curve in flight                           |
| 5    | pawn   | Submachine Gun        | 8               | Very fast rounds, fast fire rate                 |
| 6    | pawn   | Pump Shotgun          | 14              | Projectile                                       |
| 7    | pawn   | Double-Barrel Shotgun | 10 per pellet   | 3 pellets in a spread                            |
| 8    | pawn   | Burst Rifle           | 15              | Fires in bursts                                  |
| 9    | knight | Assault Rifle         | 25              |                                                  |
| 10   | knight | Marksman Rifle        | 25              |                                                  |
| 11   | bishop | Light Machine Gun     | 20              | Long magazine                                    |
| 12   | bishop | Sniper Rifle          | 40              | Slow, high damage                                |
| 13   | rook   | Laser Gun             | 12              | HITSCAN point-and-shoot (the original gun mechanic) |
| 14   | rook   | Grenade Launcher      | 35              | Splash damage                                    |
| 15   | queen  | Bazooka               | 60              | Slowest projectile, small blast radius           |
| 16   | king   | Knife                 | instant kill    | Melee                                            |

Exact speeds, fire rates, magazine sizes and reload times live in `types/weapons.ts` and are tuned in playtests.

### Weapon behaviors

- Boing Blaster (bounce): reflects off stone ruin walls and the map edge, up to its `bounces` (3). Trees and rocks are not bounce surfaces: they absorb the shot and take its damage. Range keeps counting across bounces, and a shot with no bounces left dies on the next wall or edge.
- Boomerang Gun (curve): the round turns at a constant rate (`curveRadPerSec`) at constant speed, and collides like any other round along its curved path.
- Burst Rifle (burst): one shot fires 3 rounds 70 ms apart from the original aim. Each round uses one round of ammo; if the magazine runs out mid-burst the rest of the burst is dropped and the reload starts. The fire interval applies to starting a burst. A kill or death cancels the rest of the burst.
- Grenade Launcher and Bazooka (splash): when the projectile ends (hits a player, cover, wall, the edge, or reaches its range) it damages the opponent if within the splash radius plus player radius of the impact point, and every intact tree or rock within the splash radius. Walls block splash to the opponent; safe zones are immune; the shooter is never damaged. A direct hit on the opponent or on cover deals damage once, not direct plus splash. Projectile kills advance the tier but never win the match.

## 6. Projectiles and netcode

- All weapons except the Laser Gun (hitscan) and the Knife (melee) fire server-authoritative projectiles.
- Projectile hits use lag compensation: a rewind window like the existing hitscan, max 200 ms.
- Projectiles should be dodgeable to an extent without being too easy; speeds are tuned during development.
- Lag compensation for projectiles: on spawn, a projectile is advanced by the shooter's one-way latency (max 200 ms). Projectiles freeze during chess phases and resume in the next gun phase.

## 7. Map

- Size: 1600 wide x 800 tall.
- The whole map is visible on a laptop screen, scaled to fit. No camera follow.
- Look: organic, Middle-Earth-inspired; no visible grid.
- Symmetry: mirrored (180-degree rotational symmetry) so neither base has an advantage.
- Bases: two, at opposite corners (P1 bottom-left, P2 top-right). The existing corner safe zones are kept as-is.
- Cover:
  - Solid stone ruin walls and the map edge are indestructible. They are the surfaces the Boing Blaster bounces off.
  - Trees (40 HP) and rocks (80 HP) are breakable. Each bullet subtracts its damage from the cover's HP.
  - Collision uses axis-aligned rectangles; the organic look is rendering only.
- Broken cover stays broken for the rest of the match, across all chess/gun phase switches. Cover HP also persists across phases.

## 8. Visual design

### Style and pipeline

- Storybook fantasy, heavily influenced by the art style of Adventure Time (the style only; never copy its characters): hand-painted warm feel, simple rubber-hose characters with selective detail, sometimes-eerie backgrounds, lots of squash-and-stretch comedy. Still Middle-Earth organic.
- All art is procedural: drawn in code (canvas 2D / SVG), no image asset files.
- Fonts are the only external assets (Google Fonts): a chunky hand-lettered display font (Luckiest Guy) for headings, banners and the HUD; a clean rounded sans (Nunito, weights 400/700/800) for small text (clocks, move list).
- UI panels look like painted wood / parchment signs with thick outlines, drawn in CSS/SVG.
- Rendering: keep Excalibur for the arena loop and scene. Arena art is drawn by pure procedural draw functions (e.g. `drawPawn(ctx, pose, palette)`), cached to offscreen sprites when static (terrain, cover) and drawn per frame when animated (characters, projectiles).
- HUD, chess board and screens are React + SVG. Draw functions are shared between arena, HUD and screens.
- Target: desktop/laptop only (mouse + keyboard); the arena is scaled to the viewport. Mobile is out of scope.
- Audio is out of scope for now (later pass).

### Layout

- The main stage swaps hard between the chess board and the arena per phase. A persistent HUD strip sits on top in both phases. No paused-game thumbnail (may revisit after playtests).
- HUD strip: two painted nameplates (portrait of the current-tier piece, kill count, chess clock) and a center phase banner with the round timer.
- A 16-slot tier ladder (8 pawns, 2 knights, 2 bishops, 2 rooks, queen, king) shows both players' progress.
- Gun-phase overlay: bottom-right panel with own HP bar, weapon icon, and ammo / reload state.
- Phase transition: ~1.5 s dramatic transition with a "ROUND — GUN!" / "ROUND — CHESS!" style banner and a stage wipe between board and arena. Visual only for now (no gong until the audio pass).

### Chess

- A custom React/SVG board replaces chessboardjs (and jQuery).
- The board floats on an abstract painted backdrop decorated in the Middle-Earth battlefield style (no literal table or setting).
- Squares: hand-painted hay gold (light) and soil brown (dark) with visible texture and slightly wobbly edges. Moss creeps on the forest team's corners and ash on the ember team's corners. Thick painted wooden frame.
- Pieces are the same team-colored characters used in the arena.
- Animation: subtle idle breathing squash; moves hop with squash-and-stretch; a capture flattens the captured piece in a comic "poof" while the capturer does a small victory hop; check makes the checked king sweat and shake; checkmate gets a bigger finale.
- Implemented (`frontend/src/components/ChessBoard.tsx`, `components/board/`): painted squares with seeded edge wobble (at most 1.5 px) and brush strokes, moss on white's corners (a1, h1) and ash on black's (a8, h8), wood Panel frame with coordinates, last-move hatch, selection outline, check glow. Moves, captures (victim flattens and poofs, capturer does a victory hop) and check (sweat face, 2 px shake) are animated; idle breathing runs only on the side to move; reduced motion cuts them. Click to pick a piece up: it lifts off its square and follows the cursor while its legal targets (from chess.js, display only; the server stays authoritative) light up in the mover's team highlight; clicking a target places it (it hangs over the target until the server answers, then drops with a landing squash), any other square puts it back. Capture brackets, side rails and the checkmate finale are not built yet. `board.dark` was lightened so the ink outline reads at 3:1 against it.

### Characters

- 3/4 top-down perspective (Zelda-like): characters are drawn upright with a visible face and torso; the ground is flat 2D. Collision stays axis-aligned rectangles/circles; sprites are depth-sorted by y.
- Six piece types (pawn, knight, bishop, rook, queen, king), each with a distinct silhouette and a simple face.
- Faces react: wince/squish on hit, grin on kill, sweat at low HP, fumble on reload.

### Teams and map art

- P1 = deep forest team = white in chess; owns the earthy bottom-left half. P2 = ember red team = black in chess; owns the dark top-right half.
- Team color tints clothing and base, never the face/skin.
- Each client rotates its rendered view 180° so its own base is always bottom-left (safe because the map is 180° rotationally symmetric). Rendering only; server coordinates are unchanged.
- Earthy half palette: moss green, deep forest, leaf olive, soil brown, hay gold. Dark half palette: ash black, charred gray, ember red, molten orange (Mordor-like).
- The halves meet in a gradual diagonal "blight" blend (grass → scorched earth, living → charred trees, ash drifting into meadow); no hard line. Stone ruin walls sit along the middle as transition landmarks.
- Breakable cover keeps identical collision, but its art depends on the half: living trees / mossy boulders on the earthy side, charred snags / obsidian-streaked rocks on the dark side.

### Mood arc

- Each phase has its own tint: chess = warm golden-hour light with fireflies; gun = slightly uncanny dusk and fog, glowing mushrooms, long shadows. Never scary, just a little uncanny.
- On top of that, the whole world darkens smoothly with the highest tier either player has reached (tier 1 → 16), capped short of black so readability is kept.
- The king/knife tier gets a dedicated eerie finale: red-tinted sky, pulsing vignette, drifting ash.

### Weapons and effects

- Each of the 16 weapons has its own procedurally drawn sprite (HUD icon + in hand), a distinct projectile visual (e.g. a squiggly Boing round with a bounce effect, a curved trail for the Boomerang Gun, a fat round bazooka shell), a muzzle flash and a hit splat.
- Hit feedback: squash flash, damage numbers, short screen shake; subtle at low damage.

### Screens

- Home: a painted title scene with the two team characters facing off; room code entry on an animated wooden sign.
- Waiting: characters idle and the room code is shown prominently.
- Victory: the winning piece does a victory pose and the loser slumps; the win reason (checkmate / timeout / knife / stalemate / forfeit) is shown as a banner, with stats on a parchment panel.
- Connection/rejoin overlay styled to match.

### Palette

Hex values live in `types/palette.ts`; that file is the single source for colors. This table names the tokens.

| Token                  | Hex       | Role                                    |
|------------------------|-----------|-----------------------------------------|
| `ink`                  | `#2A1E17` | Thick outlines, text                    |
| `parchment`            | `#F3E3C0` | Panels                                  |
| `wood`                 | `#8A5A33` | Signs, board frame                      |
| `woodShade`            | `#5E3B20` | Wood shading                            |
| `skin`                 | `#F2C9A0` | Character face and hands (never tinted) |
| `skinShade`            | `#D9A47A` | Skin shading                            |
| `earth.moss`           | `#6B8E3D` | Earthy half                             |
| `earth.deepForest`     | `#2F5D3A` | Earthy half                             |
| `earth.leafOlive`      | `#8A9A4B` | Earthy half                             |
| `earth.soilBrown`      | `#6B4A2F` | Earthy half                             |
| `earth.hayGold`        | `#D9B24C` | Earthy half                             |
| `blight.ashBlack`      | `#1E1B1A` | Dark half                               |
| `blight.charredGray`   | `#4A4542` | Dark half                               |
| `blight.emberRed`      | `#C8402A` | Dark half                               |
| `blight.moltenOrange`  | `#F07A2B` | Dark half                               |
| `mood.dusk`            | `#4A4E80` | Gun-phase dusk grade (blue-violet)      |
| `board.light`          | `#E2C27D` | Chess light squares                     |
| `board.dark`           | `#9A6B45` | Chess dark squares (ink outline 3.52:1) |
| `team.p1.base`         | `#2F5D3A` | Forest team clothing/base (P1, white)   |
| `team.p1.shade`        | `#1F3F27` | Forest team shading                     |
| `team.p1.highlight`    | `#5C8F5A` | Forest team highlight                   |
| `team.p2.base`         | `#C8402A` | Ember team clothing/base (P2, black)    |
| `team.p2.shade`        | `#8A2A1B` | Ember team shading                      |
| `team.p2.highlight`    | `#F07A2B` | Ember team highlight                    |
| `team.p2.body`         | `#DC5D2B` | Ember main body fill (value-lifted; `team.p2.base` becomes its shade band) |

### Implementation order

Each item is a separate PR.

1. Docs + palette tokens + glossary.
2. UI foundation: fonts, global CSS, painted panel components, layout with the persistent HUD strip (no art).
3. Character kit: six piece drawings, faces, team palettes, squash/stretch pose system, dev gallery page.
4. Custom SVG chess board using the character kit (move/capture/check animations), removing chessboardjs + jQuery.
5. Arena terrain and cover: two-halves map, blight blend, per-half cover art.
6. In-arena characters, rotated view, depth sorting, HP/ammo/ladder HUD.
7. Weapons: 16 sprites, projectiles, effects, hit juice.
8. Phase transition banner (visual only) + world-darkening arc.
9. Home, waiting, victory and connection screens.

## 9. Process

- PRs are small, modular and atomic.
- The user reviews and merges every PR. Agents never merge or deploy.

## 10. Open questions / to tune

- Projectile speeds, fire rates, magazine sizes, reload times, splash radii, knife reach and facing angle.
- Exact map art and zones (forest, ruins, plains).
- Assumption pending user confirmation: an empty magazine reloads automatically (in addition to R).
- Visual design: exact darkening curve and cap; tier-ladder visual details.
- Assumptions pending user confirmation: splash never damages the shooter; trees/rocks absorb Boing Blaster shots instead of bouncing them; each Burst Rifle round uses one round of ammo; a bounced Boing Blaster shot never damages its own shooter.

## 11. Decision log

| Date       | Decision |
|------------|----------|
| 2026-12-13 | DESIGN.md created as the source of truth for game design. |
| 2026-12-13 | Match structure unchanged (3 min chess / 3 min gun, 15+10, win priority checkmate > timeout > knife kill > stalemate). |
| 2026-12-13 | Gun phase becomes a battledudes.io-style top-down 2D shooter: WASD, mouse aim, left click fire, R reload; no vehicles; chess theme. |
| 2026-12-13 | 16 tiers, one weapon each, one tier per piece on a side (8 pawns, 2 knights, 2 bishops, 2 rooks, queen, king); skin = current piece; knife kill ends the match. |
| 2026-12-13 | 100 HP, per-hit weapon damage, respawn at base with full HP keeping tier and kills; knife is an instant melee kill. |
| 2026-12-13 | Full 16-weapon roster fixed (see section 5); Boing Blaster is the only bouncing weapon; Laser Gun is the only hitscan. |
| 2026-12-13 | Server-authoritative projectiles with lag compensation (max 200 ms rewind) for all non-hitscan, non-melee weapons. |
| 2026-12-13 | Map is 1600x800, fully visible and scaled to fit, 180-degree symmetric, bases at opposite corners (P1 bottom-left, P2 top-right). |
| 2026-12-13 | Cover: indestructible stone ruins and map edge; breakable trees (40 HP) and rocks (80 HP); damage persists and broken cover stays broken for the whole match. |
| 2026-12-13 | PRs are small and atomic; the user reviews and merges all of them. |
| 2026-12-13 | No chess-to-gun or gun-to-chess effects; the games only touch at the stalemate tiebreak. Timeout and stalemate rules unchanged. |
| 2026-12-13 | Scope of the next design pass is visual design of both chess and the gun game. |
| 2026-12-13 | Fire rate, magazine and reload time are per weapon and server-enforced; R reloads; tier advance and respawn give a full magazine; an empty magazine auto-reloads (assumption pending user confirmation). |
| 2026-12-13 | Projectile lag compensation: on spawn a projectile is advanced by the shooter's one-way latency (max 200 ms); projectiles freeze during chess phases and resume in the next gun phase. |
| 2026-12-13 | Weapon behaviors: Boing Blaster bounces off walls and the map edge (trees/rocks absorb), Boomerang curves at a constant turn rate, Burst Rifle fires 3 rounds 70 ms apart (each uses ammo), splash weapons hit the opponent and breakable cover in radius (walls block, no self-damage, direct hits deal damage once) (assumptions pending user confirmation). |
| 2026-12-15 | Visual style and pipeline: storybook fantasy influenced by Adventure Time's art style (never its characters); all art procedural (canvas 2D / SVG), fonts are the only external assets; Excalibur kept for the arena loop with shared pure draw functions; desktop only. |
| 2026-12-15 | Layout: hard swap between chess board and arena per phase with a persistent HUD strip (nameplates, phase banner, 16-slot tier ladder); gun-phase overlay bottom-right (was bottom-left, see 2026-12-20); ~1.5 s visual-only phase transition. |
| 2026-12-15 | Chess board: custom React/SVG board (replaces chessboardjs and jQuery) on a painted backdrop; hay gold / soil brown squares, team moss/ash corners, wooden frame; pieces are the arena characters with squash-and-stretch move, capture, check and checkmate animations. |
| 2026-12-15 | Characters: 3/4 top-down perspective, six piece types with distinct silhouettes and reactive faces; collision unchanged (axis-aligned), sprites depth-sorted by y. |
| 2026-12-15 | Teams and map art: P1 forest (white, bottom-left, earthy half) vs P2 ember (black, top-right, dark half); team color tints clothing never skin; each client rotates its view 180° so its base is bottom-left; diagonal blight blend between halves; per-half cover art with identical collision. |
| 2026-12-15 | Fonts: Luckiest Guy (display: headings, banners, HUD) and Nunito 400/700/800 (body: clocks, small text), loaded from Google Fonts; exposed as CSS vars `--font-display` and `--font-body`. |
| 2026-12-15 | Mood arc: per-phase tint (chess golden hour, gun uncanny dusk) plus world darkening with the highest tier reached, capped short of black, and an eerie king/knife-tier finale. |
| 2026-12-15 | Weapons and effects: 16 procedural weapon sprites, distinct projectile visuals, muzzle flash and hit splat; hit feedback is squash flash, damage numbers and short screen shake. |
| 2026-12-15 | Screens: painted home title scene with wooden room-code sign, waiting screen, victory screen with pose, reason banner and parchment stats, matching connection/rejoin overlay. |
| 2026-12-15 | Palette tokens: hex values live in `types/palette.ts` as the single source for colors; DESIGN.md names the tokens (section 8). |
| 2026-12-15 | Audio is out of scope for now (later pass); the phase transition has no gong yet. |
| 2026-12-15 | Visual implementation order fixed as 9 separate PRs (docs and palette first, then UI foundation, character kit, chess board, arena terrain, in-arena characters, weapons, transition and mood arc, screens). |
| 2026-12-15 | Character kit: pure canvas-2D draw functions (`drawCharacter`, `drawShadow`) for six pieces x two teams, driven by a `Pose` (squash, lift, lean, aim, expression, blink); wobble comes from a seeded hash so frames are deterministic; skin/skinShade palette tokens added; HUD portraits use it; dev-only gallery at `/?gallery`. |
| 2026-12-19 | Arena terrain and cover in the game: the ground and per-half cover art come from the art bible (`frontend/src/art/arena/`). One shared ground seed; a cover looks living or charred by the sign of the vitality field at its center (E2). Cover outline is about half the character weight (C10). Broken cover simply disappears (no stage-3 remnant in the game, E3 skipped); no buried board nod (E8). Mood and tint come in a later PR. |
| 2026-12-19 | Weapon art decisions W1-W9 adopted (sprite contract {w,h,grip,muzzle}, one team-tinted accent per weapon, trail/flash/splat formulas, damage-number bands, tier-up and kill-confirm timings, laser 90 ms, knife swipe 140 ms with hit at 70 ms, tracers drawn from the gun muzzle (visual only), ammo readout with low-ammo at 25%, visual caps of 12 projectiles per player and 40 total); see `docs/art/weapons.md`. Sprites and effect draw code live in `frontend/src/art/weapons/` (dev target imports them); arena and HUD wiring follows in separate PRs. |
| 2026-12-19 | Character kit upgrades (owner-accepted art-bible proposals): `team.p2.body` token (ember main fill lifted, `team.p2.base` becomes the shade band; 2.05:1 against forest); redundant team cues on all six pieces (forest rounded leaf shapes and soft rim, ember angular horn/flame shapes, zig-zag hem and hard rim); parchment halo outside the ink outline so characters read on the opposite-half ground; hop loop 700 ms and hit loop 600 ms; new poses (`runPose`, `recoilPose`, `reloadPose`, `deathPose`, `spawnPose`, `tierUpPose`, `lungePose`, `slumpPose`), `facing`, `ko` and `dizzy` expressions. |
| 2026-12-19 | Screens implemented from the screens mock with data the client has: hanging wood sign with a native single-textbox room code, waiting screen with copy code and silhouette opponent, victory with ribbon, poses and key-row emphasis per win reason (players named "Player 1/2", since the client does not know which one it is), connection overlay with a ring counting down to the next reconnect attempt. Not built (needs data the client lacks): opponent-left state, "You lose" variant, joining/not-found states on the sign, 30 s rejoin grace ring. `/?target=screens` now renders the production components. |
| 2026-12-19 | Chess board built as designed in the 2026-12-15 entry (chessboardjs and jQuery removed). Owner decisions: `board.dark` lightened to `#9A6B45` so the character outline reads at 3:1 on dark squares (ui.md proposal 5); idle breathing only on the side to move (part of proposal 7); other proposals adopted as written. Side rails, capture brackets, legal-move dots and the checkmate finale follow in later PRs. |
| 2026-12-19 | U6 adopted: the phase transition is a visual overlay only (no server intermission, gameplay timing unchanged). The overlay never blocks input and never parks over the live stage: a wipe band sweeps across and a ROUND N banner pops, ~1.5 s total; reduced motion is a fade with no wipe. Round N is derived client-side (gun phase N is round N, the chess after it opens round N+1); the banner also shows once at match start. |
| 2026-12-19 | In-arena characters: kit characters at size 70 (K7; pawn about 54 px, king about 71 px tall) standing on the collision centre with a contact shadow under every one (C5), idle breathing from a scene render clock and a subtle bounce while moving; characters and cover are depth-sorted by bottom y (feet y for characters). The 180° rotated view is implemented client-side (`game/view.ts`): positions map (x, y) to (W-x, H-y) for p2, art stays upright so light stays top-left, WASD is screen-space (W = up) and mouse aim/click are mapped back, so prediction, reconciliation and the server stay in world coordinates. |
| 2026-12-19 | Weapons and effects in the arena: fighters hold their weapon (own aim at the crosshair; opponent toward their last shot for 1.5 s, else toward me); W7 muzzle start is implemented visually only, with tracers drawn from the gun muzzle and sliding onto the true server position over 80 ms, server spawn unchanged. All effects (muzzle flash, hit splat, damage number, hit squash, shake, splash ring, laser beam, knife swipe) are derived client-side from successive state diffs (new projectile id = shot, HP drop = hit, vanished projectile = impact; no protocol change), with W9 caps. Shake moves the arena view only (6 px / 200 ms cap, local damage and explosions within 300 px, off with reduced motion). Known gap: a knife swing that misses is not visible in state, so it shows no swipe. |
| 2026-12-19 | Mood in the arena (gun phase only; the arena is never shown in the chess phase, so the golden-hour tint stays unused there): C3 gun dusk grade (`mood.dusk` blue-violet multiply 0.20, long shadows 1.8, low fog), C4 darkening with the highest tier either player holds (0 at tier 1 to 0.32 at tier 16, eased over about 1 s; snaps under reduced motion), E4 counts as written (9 fog bands, 60 ash flecks; glowing mushrooms and fireflies not drawn yet), E5 `mood.dusk` palette token, E6 king/knife finale with an ember tint on the world below the characters, drifting ash and a pulsing vignette on top of everything but the HTML HUD. Characters, projectiles and effects take half the darkening and none of the finale tint, so team colors stay readable. Implemented as multiply tints on the Excalibur graphics (canvas blend modes do not compose with the scene), code in `frontend/src/art/arena/mood.ts`. |
| 2026-12-21 | Chess moves are pick-up-and-place: the clicked piece is carried under the cursor, legal target squares fill with the mover's `team.*.highlight` (outlined in `team.*.base`), and a placed piece drops from carry height instead of hopping from its origin; a captured victim is hit when the drop touches down. Clicks on non-legal squares put the piece back without sending a move. chess.js is now a frontend dependency for legal targets only. |
| 2026-12-19 | Painted HUD (ui.md U1-U4, W8, C9): UI unit `u` (1 at 1366 wide to 1.25 at 1920, CSS var `--u`, HUD regions use `zoom: var(--u)`), strip 96/120 with mirrored nameplates (kills badge, clock states running/paused/low/flagged), round-timer plaque on woodShade with a last-10 s low look, ladder with a tick per player and circle/diamond current-tier markers plus next-tier halo, bottom-right gun overlay (weapon icon from `drawWeapon`, HP bands with low-HP hatch and ghost bar, ammo pips up to 12 else number, reload bar, low-ammo "!" at 25% rounded up, never for a one-round magazine). Overlay has `pointer-events: none` and an optional `faded` prop; wiring the fade to action under the overlay needs GunGame. Pure rules in `frontend/src/components/hud/helpers.ts`. |
| 2026-12-20 | Gun-phase overlay moved from bottom-left to bottom-right: every client rotates its view so its own base (spawn) is bottom-left, and the overlay hid the player's own character at spawn; bottom-right is a neutral corner with no base. Insets mirrored (right 56, bottom 14); still `pointer-events: none` and clear of the central 50% x 50%. |
