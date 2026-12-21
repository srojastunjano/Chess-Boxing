# Art Bible: UI, HUD and Screens

UI chapter of the [Art Bible](README.md). Source of truth for what the game shows is [DESIGN.md section 8](../../DESIGN.md#8-visual-design) (Layout, Chess, Screens); type and contrast baselines are [README sections 11 and 12](README.md#11-typography-and-ui-quick-rules). Anything new is labelled **Proposal** and collected in [Open decisions](#10-open-decisions). Colors are tokens from [`types/palette.ts`](../../types/palette.ts) (CSS vars like `--ink`, `--team-p1-base`); no hex here or in code.

Live mockups (dev only, built from the real `Panel`, CSS vars and character kit):

```
npm run dev
open http://localhost:5173/?target=hud       # frame toggle 1366x768 / 1920x1080, chess / gun, gun states
open http://localhost:5173/?target=screens   # home, waiting, victory, connection lost (1366x768)
```

Sources: `frontend/src/dev/targets/pages/Hud.tsx`, `pages/Screens.tsx`, `ui/MockHud.tsx`, `ui/ui.css` (class prefix `tui-`).

## 1. UI principles

| Principle | Means | Test |
|---|---|---|
| **Painted signs, not chrome** | Every surface is a wood or parchment sign: thick `ink` outline (4 px), irregular corners, hard offset shadow, no glass, no gradients except wood grain and soft shadows ([DESIGN 8](../../DESIGN.md#style-and-pipeline)) | Could a carpenter have made it? |
| **Glance in under half a second** | In combat the eye gets three things: own HP/ammo (bottom-right), tier ladder (top center), opponent position. Numbers are big Luckiest Guy; everything else is quiet | Cover the arena: can you read HP, ammo and tier from the corner of the eye? |
| **Never cover the arena center** | HUD lives in the top strip and one bottom-right overlay. The central 50% x 50% of the stage is reserved for the game; popups there are only allowed during the phase transition and on full screens | Overlay footprint never intersects the central box ([section 2](#2-layout-grid-and-safe-areas)) |
| **Transparency by default** | Both players' kills, weapon and chess clock are always on screen, in both phases ([DESIGN 1](../../DESIGN.md#1-match-structure)) | Opponent clock readable during gun; opponent weapon readable during chess |
| **One accent per region** | Hay gold = reward/attention (kills, timer, primary button); molten orange = urgency (low time, reload); ember = danger/check. Never two in one component | README [section 6](README.md#6-color) saturation budget |
| **No state by color alone** | Every state has a second cue: shape, pattern, icon, text or motion ([README 12](README.md#12-accessibility-checklist)) | Grayscale + deuteranopia pass |
| **Characters are the UI's mascots** | Portraits, ladder and screens reuse the kit's draw code, same poses and faces | No second drawing of a piece anywhere |

## 2. Layout grid and safe areas

UI unit `u` scales the whole HUD. **Proposal:** `u = clamp(1, 1 + 0.25 * (viewport width - 1366) / 554, 1.25)`, so 1366x768 is `u = 1` and 1920x1080 is `u = 1.25`. Below 1366x768 is unsupported (desktop only, [DESIGN 8](../../DESIGN.md#style-and-pipeline)). All px below are at `u = 1`.

| | 1366x768 | 1920x1080 |
|---|---:|---:|
| `u` | 1 | 1.25 |
| HUD strip height | 96 | 120 |
| Stage (viewport minus strip) | 1366x672 | 1920x960 |
| Arena scale (1600x800 into stage) | 0.84 (1344x672, 11 px side bars) | 1.20 (1920x960, fills it) |
| Chess board (square size, frame) | 68 (8 x 68 + 2 x 26 frame = 596) | 85 (745) |
| Edge safe inset | 12 | 15 |

![HUD, chess phase, 1366x768](img/ui-hud-chess.png)

| Rule | Value |
|---|---|
| Strip grid | `1fr auto 1fr`: nameplate, banner (500 wide), nameplate. Padding 6 x 12, gap 14, panels 84 tall |
| Nameplate order | You on the left, Opponent on the right, always (mirrored layout, team stripe on the outer edge) |
| Gun overlay | 320 wide, bottom-right of the stage (neutral corner: each client draws its own base bottom-left, so the overlay never hides your spawn); right offset 56, bottom 14 |
| Arena no-cover box | Central 50% x 50% of the stage: no panel, tooltip or damage log may intersect it |
| Chess side rails | **Proposal:** left of the board "captured pieces" tray, right "moves" list, parchment panels, 220 wide, aligned to board top; hidden below 1500 px wide |
| Z-order | 0 backdrop, 1 board or arena, 2 gun overlay, 3 HUD strip, 4 transition wipe and banner, 5 full-screen overlays (victory, connection), 6 focus rings and tooltips |

| Element | Chess phase | Gun phase |
|---|---|---|
| Stage | Board on painted backdrop | Arena (hard swap, no paused thumbnail) |
| HUD strip | Same strip; own clock chip active when it is your move | Same strip; both clock chips paused (dimmed) but readable |
| Phase banner | "CHESS" and round timer | "GUN" and round timer |
| Gun overlay | Hidden | Shown |
| Ladder | Same; opponent tier visible | Same |
| Opponent gun stats | In nameplate: weapon, piece, kills | In nameplate |

## 3. Type scale, minimums, contrast

Faces ([DESIGN 8](../../DESIGN.md#style-and-pipeline)): **Luckiest Guy** (`--font-display`) for banners, names, numbers; **Nunito** (`--font-body`) 700/800 for clocks, labels and body. Clocks, timers, ammo and kill counts always use `font-variant-numeric: tabular-nums` so digits do not jitter. Luckiest Guy gets an `ink` text-shadow (`0 2px 0`) on wood; never on parchment.

| Role | Face and weight | Size px (rem) | Notes |
|---|---|---:|---|
| Screen logo | Luckiest | 96 (6) | `earth.hayGold` with `ink` double shadow |
| Result headline ("You win!") | Luckiest | 72 (4.5) | |
| Result ribbon (reason) | Luckiest | 64 (4) | `parchment` on wood |
| Sign title | Luckiest | 28 (1.75) | |
| Phase title | Luckiest | 28 (1.75) | `letter-spacing 0.06em` |
| Room code cell | Luckiest | 38 (2.4) | `ink` on `parchment` |
| Button | Luckiest | 30 (1.9) | |
| Nameplate weapon, overlay weapon | Luckiest | 20 (1.25) | Ellipsis, full name in `title` |
| Ammo number, kill count, stats heading | Luckiest | 22 / 22 / 20 | HUD numbers |
| HP number | Luckiest | 20 (1.25) | |
| Chess clock idle / active / low | Nunito 800 | 20 / 24 / 24 | Low shows tenths (`0:07.4`) |
| Round timer | Nunito 800 | 20 (1.25) | |
| Nameplate name, piece, board coordinates, ammo suffix, stats body | Nunito 800 / 700 | 14 (0.875) | |
| Kills caption, hints under signs | Nunito 800 | 12 (0.75) / 14 | 12 is the tertiary floor |
| Damage numbers in arena | Luckiest | 16 at design size | At least 12 after scaling ([README 11](README.md#11-typography-and-ui-quick-rules)) |

Minimums (README 11): Luckiest 20 px, Nunito 14 px (12 tertiary), weight 700+ below 16 px, measured at `u = 1` on 1366x768. Line length stays under 45 characters on signs.

### Contrast pairs

Computed with the WCAG relative-luminance formula from the palette tokens (the Palette target uses the same function). Text needs 4.5:1, or 3:1 for text of at least 24 px (or 18.66 px bold) and for non-text graphics.

| Foreground on background | Used for | Ratio | Verdict |
|---|---|---:|---|
| `ink` on `parchment` | All parchment text | 12.77 | Pass |
| `parchment` on `wood` (lightest point of the grain gradient) | Phase title, sign title, coordinates | 4.61 | Pass |
| `parchment` on `woodShade` | Wood text near the dark edge | 7.80 | Pass |
| `earth.hayGold` on `woodShade` | Round timer plaque | 4.91 | Pass |
| `earth.hayGold` on `ink` | Logo, low-contrast fallback | 8.04 | Pass |
| `ink` on `earth.hayGold` | Primary button, kill badge | 8.04 | Pass |
| `parchment` on `team.p1.base` | Active clock chip, P1 | 6.03 | Pass |
| `parchment` on `team.p2.base` | Active clock chip, P2 | 3.92 | Large text only (clock is 24 px bold); never for 14 px text |
| `blight.moltenOrange` on `ink` | Low-time clock digits | 5.80 | Pass |
| `team.p1.shade` on `parchment` | Nameplate name, P1 | 9.21 | Pass |
| `team.p2.shade` on `parchment` | Nameplate name, P2 | 6.82 | Pass |
| `ink` on `board.light` | Board text | 9.45 | Pass |
| `ink` on disabled button fill (`parchment` 55% / `wood`) | Disabled button | 6.98 | Pass |
| `earth.moss`, `earth.hayGold`, `blight.emberRed` on `ink` | HP fill vs track (non-text) | 4.29 / 8.04 / 3.26 | Pass (3:1) |
| `earth.hayGold` on `wood` | Do not use | 2.90 | **Fail** |
| `ink` on `wood` | Do not use | 2.77 | **Fail** |
| `ink` on `board.dark` (character outline) | Piece outline on dark squares | 3.52 | Pass (3:1; was 2.90 before proposal 5) |
| `parchment` on `board.dark` | Do not use for text | 3.63 | **Fail** |

Findings: the current `.phase-timer` (hay gold straight on the wood gradient, top of the grain at 2.90) fails; the mock puts it on a `woodShade` plaque (4.91). Characters on `board.dark` squares have almost no fill contrast (`team.p2.base` 1.12, `team.p1.base` 1.37) and the `ink` outline was 2.90, below the 3:1 [README 3](README.md#3-arena-readability-hierarchy) promises; resolved by Proposal 5 in [section 10](#10-open-decisions) (the fill contrast is still low, the outline carries the piece).

## 4. Components

![Nameplate, gun overlay and clock states](img/ui-hud-states.png)

### 4.1 Nameplate (parchment Panel, 84 tall, about 400 wide)

| Part | Spec |
|---|---|
| Portrait | 60 px medallion, 3 px `ink` ring, team radial fill (`highlight`, `base`, `shade`); kit `CharacterCanvas` size 50 of the **current tier's piece**, idle animation, desynced seed; face never team-tinted |
| Identity | Label ("You"/"Opponent", Nunito 800 14, `team.*.shade`), weapon name (Luckiest 20), piece (14, capitalized) |
| Kill count | 50 px `hayGold` badge, 3 px `ink` ring, number Luckiest 22, caption "kills" 12 px. On a kill: pop 200 ms overshoot 1.1 then 120 ms settle; portrait swaps piece at the squash minimum |
| Team stripe | 10 px `team.*.base` on the outer edge |
| Clock chip | Min 86 wide, tabular; states below |

| Clock state | Look | Non-color cue |
|---|---|---|
| Paused (gun phase, or not your turn) | `ink` text at 75% (about 6:1), 20 px, no chip | No chip |
| Running | Team-colored chip (`base` fill, `parchment` text, `ink` 3 px border), 24 px bold | Chip + larger size |
| Low time (under 10 s) | `ink` chip, `moltenOrange` digits, tenths shown, chip pulses with a 4 px `moltenOrange` ring at 1 Hz | Tenths, pulse, ink fill (differs from both team chips) |
| Flagged (0:00) | Chip stays `ink`, digits `parchment`, no pulse | Text "0:00.0" |

Reduced motion: pulse becomes a static 4 px ring. Under 3 flashes per second always.

### 4.2 Phase banner and round timer (wood Panel, 500 x 84)

| Part | Spec |
|---|---|
| Title | "CHESS" or "GUN", Luckiest 28, `parchment`, `ink` shadow, centered |
| Round timer | Plaque: `woodShade` fill, 3 px `ink` border; Nunito 800 20 `hayGold`; counts down `3:00` to `0:00` |
| Last 10 s | **Proposal:** plaque switches to the low-time chip look (`ink` fill, `moltenOrange` digits) |
| Ladder | Below the title, centered ([4.3](#43-tier-ladder)) |

### 4.3 Tier ladder

16 slots in 6 groups (8 pawns, 2 knights, 2 bishops, 2 rooks, queen, king), about 402 px wide. Details are open in [DESIGN 10](../../DESIGN.md#10-open-questions--to-tune), so everything in this table is a **Proposal**.

| Element | Spec |
|---|---|
| Slot | 22 x 22 parchment glyph tile, 2 px `ink` border, text-style piece glyph (U+FE0E, never emoji). Slots 2 px apart, groups 6 px apart. King slot: `hayGold` tile with `emberRed` glyph |
| Progress ticks | Under each slot, one 9 x 6 tick per player (you left, opponent right). Reached: player's `team.*.highlight` with 1.5 px `ink` outline. Not reached: `ink` at 40% |
| Current tier | The tick becomes a 12 px marker: **circle** for you (`team.p1.base`), **diamond** for the opponent (`team.p2.base`), 2 px `ink` border, bobbing 2 px over 1.8 s. Shape, not hue, says who is who (team-ID rule, [README 4](README.md#4-team-identification-beyond-hue)) |
| Next tier (yours) | 2 px `team.*.highlight` halo on the glyph tile |
| Same tier | Both markers side by side in the tick row |
| Tier up | Marker hops to the next slot (350 ms air, hop timing of [README 9](README.md#9-animation-principles)); glyph tile pops 1.1x for 200 ms |
| Tooltip | Weapon name on hover and in `title`; ladder has an `aria-label` with both tiers |

### 4.4 Gun overlay (parchment Panel, 320 x about 92, bottom-right)

The screenshots in this section and in section 2 predate the move from bottom-left to bottom-right.

![HUD, gun phase, 1366x768](img/ui-hud-gun.png)

![HUD, gun phase, 1920x1080, low HP](img/ui-hud-gun-lowhp-1080.png)

| Part | Spec |
|---|---|
| Weapon icon slot | 54 px inset tile (`wood`, 3 px `ink`), 42 px side-view silhouette facing right, `parchment` fill, `ink` 3 px outline painted behind the fill. One silhouette per weapon, 16 total (weapons chapter, planned) |
| Weapon name | Luckiest 20, ellipsis |
| HP bar | 16 px tall pill, `ink` track, 3 px `ink` border, heart glyph left, Luckiest 20 number right |
| HP bands | More than 50: `earth.moss`. 26 to 50: `earth.hayGold`. 25 or less: `emberRed` / `moltenOrange` 135 degree hatch (6 px / 3 px), number gets "!", bar shakes 1 px at 2 Hz. Hatch, "!" and shake mean the state is never color-only |
| Damage lag (ghost bar) | A `parchment` bar sits at the old HP; holds 400 ms, then drains to the new HP in 300 ms ease-out. Fill snaps to the new value on the hit frame. Respawn refill: 500 ms ease-out |
| Ammo, magazine up to 12 | One pip (9 x 18, `hayGold`, `ink` outline) per round; spent pips are outline-only |
| Ammo, magazine 13 and up | Number (Luckiest 22) and "/ 30" (Nunito 800 14), no pips. Rationale: 30 pips are unreadable at 9 px |
| Knife | "∞", no pips |
| Empty | All pips outline-only or number "0"; it blinks twice (under 2 Hz) while auto-reload starts ([DESIGN 10](../../DESIGN.md#10-open-questions--to-tune)) |
| Reload | Pips/number are replaced by a progress bar (3 px `ink` border, `moltenOrange` fill on `parchment`) and the word "RELOAD"; fill is linear over the weapon's `reloadMs`; on complete the pips refill left to right in 120 ms. The label and bar length carry the state, not hue |
| Fade | **Proposal:** overlay drops to 55% opacity while any character or projectile is under its footprint |

### 4.5 Panel variants and states

Panels are the real `Panel` (`variant: "wood" | "parchment"`). Interactive signs (buttons, room-code cells) add states on top:

| State | Treatment |
|---|---|
| Default | 4 px `ink` outline, hard 4 px offset shadow, button fill `hayGold` (primary) or `parchment` (secondary) |
| Hover | Lift 2 px (`translateY(-2px)`), shadow 6 px; fill unchanged. 120 ms `ease-out` |
| Pressed | Drop 3 px, shadow 1 px; 80 ms; fill `hayGold` mixed 15% with `ink` |
| Disabled | Dashed `ink` border, fill `parchment` 55% / `wood`, no shadow, no hover. Text stays `ink` (6.98:1); the dashed border is the non-color cue |
| Focus | 3 px `parchment` outline at 2 px offset plus a 6 px `ink` ring outside it, so it shows on wood, parchment and the dark backdrop. Visible on keyboard focus only; targets at least 32 px high |
| Error (invalid code) | `emberRed` 4 px border, 2 px shake (3 cycles, 90 ms), inline text "That code is not 6 letters or digits." |

## 5. Chess board visual spec

![Board with selection, last move and check](img/ui-hud-chess-1080.png)

Custom React/SVG board ([DESIGN 8, Chess](../../DESIGN.md#chess)); pieces are the kit's characters drawn over it.

| Item | Spec |
|---|---|
| Squares | `board.light` / `board.dark`, 1 px `ink` 18% hairline. **Proposal:** seeded brush-stroke texture and edge wobble of at most 1.5 px (`hash()` from `shapes.ts`) |
| Frame | 26 px wood Panel (4 px `ink` outline) |
| Backdrop | Abstract painted wash of `hayGold` at 28% radial behind the board; no table, no literal setting |
| Corner art | Moss tufts on your two near corners (a1, h1), ash on the far corners; flipped with the view. Never under a piece's face; stays below 1.1 squares along an edge |
| Coordinates | Nunito 800 14 `parchment` on the frame (4.61:1), ranks on the left, files on the bottom, never inside squares |
| Piece scale | Sprite height 0.80 of the square (kit `size` 54 on a 68 square), feet at 88% of square height, head may rise 20% into the square above; contact shadow per [README 7](README.md#7-line-and-form); breathing idle only on pieces of the side to move (**Proposal**, cuts motion noise) |
| Orientation | Your side is always at the bottom |

| Highlight | Shape and pattern (hue is a bonus) | Spec |
|---|---|---|
| Selected | Thick outline | 5 px `ink` square outline plus 3 px dashed `parchment` inset; piece lifts 6% of its size |
| Legal move | Dot (empty), corner brackets (capture, **Proposal**) | 10 px radius `ink` 55% dot with 3 px `parchment` ring; capture shows four `ink` corner brackets around the target piece |
| Last move | 45 degree hatch | Both squares: `hayGold` 55% plus hatch (`ink` 28%, 4 px stripes) |
| Check | Glow + face + text | `emberRed` radial glow 0.62 squares under the king, sweat face, shake; "Check" is also announced in text (move list and an `aria-live` region), so it never relies on the glow |
| Premove / hover | **Proposal:** 2 px `parchment` outline | No fill, so it never competes with the cues above |

The four cues differ in grayscale: outline, dot, hatch, dark glow. Check the board with the Palette target's deuteranopia and grayscale filters.

| Animation | Timing (anticipation / action / settle) | Notes |
|---|---|---|
| Move hop | 120 / 350 / 150 ms (`hopPose`) | Squash 0.78, stretch 1.15, lift 0.2 of size; the piece owns its square on landing |
| Capture poof | Victim flattens to 0.2 height over 200 ms, then 8 dust puffs fade in 300 ms; capturer starts its victory hop 150 ms after the hit | Victim removed at 500 ms; puffs are `parchment` 60% with `ink` rim |
| Check sweat | Sweat drops loop every 700 ms; shake 2 px, 3 cycles of 90 ms on entering check; glow pulses at 1 Hz | Ends when the check is resolved |
| Checkmate finale | 0 to 400 ms board dims 25% (`ink`); king flattens and stars orbit it (1 s loop); winner pieces hop in file order, 60 ms stagger; result screen crossfades in at 2.4 s | At most 3 s total; hands over to the victory screen ([section 7](#7-screens)) |
| Piece idle | 3200 ms breathe loop, 2 to 3% squash | Kit `idlePose` |

Reduced motion: no hop, shake or orbit; moves cut with a 150 ms fade of the highlights, captures fade the victim in 200 ms, the king keeps a static sweat face.

## 6. Phase transition storyboard

Visual only; about 1.5 s ([DESIGN 8, Layout](../../DESIGN.md#layout)). The HUD strip (z 3) stays untouched; the wipe and banner (z 4) cover the stage only. Text is "ROUND — GUN!" or "ROUND — CHESS!" (display face, `parchment` on a wood banner 760 x 120 centered on the stage).

| t (ms) | Stage | Banner | Wipe |
|---:|---|---|---|
| 0 | Old stage frozen (inputs held) | Hidden | Starts: a painted diagonal band (`ink` edge, wood-grain fill) |
| 0 to 350 | Covered progressively | n/a | Chess to gun sweeps bottom-left to top-right (earth toward blight); gun to chess sweeps top-right to bottom-left. 350 ms ease-in-out |
| 350 | **Hard swap under the wipe** | n/a | Stage fully covered |
| 150 to 350 | | Anticipation: drops in from above at scale 0.6, 200 ms, overshoot 1.1 | |
| 350 to 470 | | Settles to 1.0 (120 ms) | |
| 470 to 1100 | New stage hidden under the band; banner holds with a 2 degree wobble (1.2 s period) | Banner, plus sub line "3:00" counting in | Band parks at the screen edges |
| 1100 to 1350 | | Exits up and fades, 250 ms ease-in | Band retracts the way it came, 350 ms, reveals the new stage (1100 to 1450) |
| 1500 | New stage live, input unlocked | Gone | Gone |

Whether the match clock and gun input wait for t = 1500 is **Proposal** 6; the default assumes the transition is a server-side intermission (round timer starts at 1500) so "gameplay never waits on a decorative animation" ([README 9](README.md#9-animation-principles)) still holds.

| Reduced motion | Behavior |
|---|---|
| Wipe | Replaced by a 150 ms crossfade of the stage |
| Banner | Fade in 150 ms, hold 1000 ms, fade out 150 ms; no scale, no wobble. Total 1.3 s; text and sub line unchanged |
| Everything else | The ladder, clocks and HUD are static as always |

## 7. Screens

All screens use the same painted backdrop as the game body (earth moss bottom-left to ember top-right), the same `Panel` signs and the character kit. 1366x768 shown; they scale with `u`.

![Home](img/ui-screen-home.png)

| Screen | Wireframe | Key states |
|---|---|---|
| **Home** | Logo (96 px, `hayGold`) top center; wood sign "Join a match" below it with six code cells and a JOIN button; P1 and P2 knights face off in the lower corners (200 px, idle, desynced). **Proposal:** sign hangs from two ropes and swings 1.5 degrees on load, an animated wooden sign per [DESIGN 8](../../DESIGN.md#screens) | Empty (all cells show a dash, JOIN disabled); partial (typed cells fill, next cell has focus ring); complete (JOIN enabled, `hayGold`); joining (JOIN shows "JOINING", cells locked); error (code not found: sign shakes, `emberRed` border, message under cells) |
| **Waiting** | Same sign titled "Waiting for your opponent", the room code in large cells (selectable), COPY CODE button, hint line; your character idle on the left, opponent as a dark silhouette on the right | Waiting (silhouette, hint); copied (button text becomes "COPIED" for 1.5 s); opponent joined (silhouette fills with color via a 300 ms pop, then the match starts) |
| **Victory / defeat** | Wood ribbon with the reason (64 px); headline (72 px); parchment stats table; REMATCH and LOBBY buttons; winner left, loser right | Per reason, below |
| **Connection lost** | Dim layer (`ink` 65%) over the live HUD and stage; wood sign "Connection lost"; ring timer with the seconds left of the 30 s rejoin grace; status line; RETRY NOW | Reconnecting (attempt n, ring counting down); failed (title "Could not connect", ring replaced by the error text, button RETRY); opponent disconnected (sign is narrower, "Opponent left. They have 22 s to rejoin.", no button) |

![Victory (checkmate)](img/ui-screen-victory.png)

| Result | Ribbon | Winner pose | Loser pose | Emphasis |
|---|---|---|---|---|
| Checkmate | "CHECKMATE" | Hop with grin (`hopPose`) | Slumped, wince, tilted | Move count and chess time |
| Timeout | "TIMEOUT" | Grin, arms up | Sweat face, slump | The loser's clock row shows 0:00 in the low-time chip look |
| Knife kill | "KNIFE KILL" | Grin, knife raised (king) | Flattened by a hit squash | Kills row |
| Stalemate | "STALEMATE" | Neutral idle for both; headline reads "Decided on kills" and names the winner ([DESIGN 1](../../DESIGN.md#1-match-structure)) | Neutral | Kills row highlighted |
| Forfeit | "OPPONENT LEFT" (or "YOU LEFT") | Grin | Empty spot, sign "No contest" | Short stats |
| Defeat (any) | Same ribbon on `woodShade`; headline "You lose" in `parchment` (not gold) | Mirrored | Mirrored | Same table, REMATCH still primary |

Stats table: Nunito 14, heading row Luckiest 20, rows Kills, Final weapon, Chess time left, Moves; tabular numerals, 2 px `ink` 25% row rules. A tied kill count with no winner reads "Draw".

![Connection lost](img/ui-screen-connection.png)

Waiting screen:

![Waiting](img/ui-screen-waiting.png)

## 8. Iconography and motion tokens

| Icon rule | Value |
|---|---|
| Grid | 24 px at `u = 1` (tiles 22 to 54 px for weapons) |
| Line | 3 px `ink`, round joins and caps, painted behind the fill (`paint-order: stroke`) so the outline stays outside |
| Fill | One flat palette token, no gradient; `parchment` on wood, `ink` on parchment |
| Pairing | An icon never stands alone for a state: heart + number, clock + digits, RELOAD + bar |
| Source | Inline SVG or the glyph set (text-style chess glyphs, U+FE0E). No emoji, no raster images |
| Weapons | Side view facing right, longest dimension fills the tile width, same silhouette in hand, icon and ladder tooltip |
| Set | Heart, bullet pip, weapon (16), piece glyphs (6), low-time marker (digits and ring, no hourglass) |

| Motion token | Value | Used for |
|---|---:|---|
| `--dur-press` | 80 ms | Button press |
| `--dur-fast` | 120 ms | Hover, settle, pip refill |
| `--dur-base` | 200 ms | Pop (banner, badge), poof flatten |
| `--dur-slow` | 350 ms | Hop air time, wipe, marker move |
| `--dur-banner` | 1500 ms | Phase transition |
| `--ease-out` | `cubic-bezier(0.2, 0, 0, 1)` | Hover, drains, exits |
| `--ease-in-out` | `cubic-bezier(0.4, 0, 0.2, 1)` | Wipe, ladder moves |
| `--ease-pop` | `cubic-bezier(0.34, 1.56, 0.64, 1)` | Overshoot (banner, badge, tier up) |
| Pulse | 1 Hz, 4 px ring | Low time, check glow |

All tokens are **Proposals** (README 9 gives the pop and hop timings); under `prefers-reduced-motion: reduce` durations drop to at most 150 ms, no scale overshoot, pulses become static.

## 9. UI review checklist

- [ ] Panel is the real `Panel` (wood or parchment), 4 px `ink` outline, tokens only, no hex
- [ ] Type uses a role from [section 3](#3-type-scale-minimums-contrast) at or above its minimum at 1366x768; numerals tabular
- [ ] Every text/background pair is in the contrast table or has a computed ratio of at least 4.5:1 (3:1 large, non-text)
- [ ] No state carried by color alone; grayscale and deuteranopia checked
- [ ] Nothing intersects the arena no-cover box; overlay clears the base square
- [ ] Both players' kills, weapon and clock visible in both phases
- [ ] Works at 1366x768 and 1920x1080 (`u` 1 and 1.25); no clipped text, no overlap
- [ ] Interactive controls: hover, pressed, disabled, focus states; targets at least 32 px high
- [ ] Motion uses tokens, stays under 3 flashes per second, and has a reduced-motion version
- [ ] Characters come from the kit; no emoji
- [ ] Target page and screenshot updated

## 10. Open decisions

All **Proposals**; owner decides, accepted items move into DESIGN.md with a decision-log entry.

| # | Proposal | Section | Needs |
|---:|---|---|---|
| 1 | UI unit `u` rule, HUD heights 96 / 120, mirrored nameplates | 2 | Owner, then HUD implementation PR |
| 2 | Tier-ladder visuals: ticks per player, circle/diamond markers, next-tier halo (open in DESIGN 10) | 4.3 | Owner |
| 3 | Timer plaque on `woodShade` instead of gold on the wood gradient; last-10 s round-timer style | 3, 4.2 | Owner; fixes the failing current `.phase-timer` |
| 4 | Ammo pips up to 12, number above; HP bands and low-HP hatch; ghost-bar timings; overlay fade under action | 4.4 | Owner and playtest |
| 5 | **Resolved 2026-12-19:** `board.dark` lightened to `#9A6B45` (outline against it is now 3.52:1, was 2.90:1); no contact patch needed | 3, 5 | Done in the chess board PR |
| 6 | Transition: banner timings, wipe direction, 1.5 s server intermission vs overlay only | 6 | Owner (touches game rules) |
| 7 | Chess side rails (captured, moves); capture brackets; idle only for side to move | 2, 5 | Owner |
| 8 | Screen details: hanging sign, error and opponent-left states, result table by reason | 7 | Owner |
| 9 | Motion tokens and icon grid | 8 | Owner |
