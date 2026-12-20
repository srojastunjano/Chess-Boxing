# Characters and Animation

Chapter of the [Art Bible](README.md). Rules for the six piece characters, their faces, team identity, poses and animation. [DESIGN.md section 8](../../DESIGN.md#characters) is the source of truth; anything new is labelled **Proposal** and collected in [Open decisions](#9-open-decisions). Proposals 1 to 5 (team cues, timings, new poses, `facing`, `ko` and `dizzy`) are **adopted** and implemented in the kit (`frontend/src/art/`); the text of sections 4 to 6 still says Proposal where it was written before the kit PR. Colors are palette tokens (`types/palette.ts`); numbers below were read from `frontend/src/art/` or measured by pixel scan on the target page.

Live reference: `npm run dev`, then `/?target=characters` (page `frontend/src/dev/targets/pages/Characters.tsx`, real `drawCharacter` and `pose.ts`). Kit gallery: `/?gallery`.

![Character sheet, sections a to c: lineup, silhouettes, expressions](img/characters-sheet-1.png)

![Character sheet, sections d to f: animation, team-ID proposal, weapon hold](img/characters-sheet-2.png)

## 1. Design philosophy

| Pillar ([README 2](README.md#2-style-pillars)) | What it means for a character |
|---|---|
| Storybook warmth | Thick ink outline, flat fill, one shade band, one highlight dab, wobbly seeded edges, skin and wood tones never pure white or black |
| Readable chaos | Rank 1 in the [hierarchy](README.md#3-arena-readability-hierarchy): the piece and its team are known from a solid shape at arena scale, before color or face |
| Squash-and-stretch comedy | Soft rubber-hose limbs, big heads, every state has anticipation, overshoot, settle; the face carries the joke |
| Uncanny but never scary | Dot eyes, simple mouths, a slightly too-wide grin; KO is a cartoon X, never gore |

Design rules for every piece:

- A piece is a chess piece worn as a costume on one shared body (round head, bean torso, noodle legs, mitten hands). Pieces differ by **hat and torso shape**, not by body plan.
- Rank is told by height and ornament: more crown, more cape, more height as the tier rises. A glance at the lineup is a glance at the progression.
- Only characters carry full-weight ink outline and full team saturation.

## 2. Construction

All units are fractions of `size` (the king's nominal height); origin is the **ground point between the feet**, up is negative y. Source: `pieces.ts`, `drawCharacter.ts`.

| Rule | Value |
|---|---|
| View | 3/4 top-down: upright body, front-facing face, flat ground. One front view for every direction (see [section 6](#6-animation-states)) |
| Origin / pivot | Between the feet at (0, 0); equals the collision center ([README 8](README.md#8-scale-and-units)) |
| Squash pivot | Ground point; squash scales around the origin so the feet stay planted, lift raises the body only |
| Contact shadow | `drawShadow`: three stacked `ink` ellipses at 14% each (about 35% in the middle), rx 0.30 * size, ry 0.075 * size, offset 0.01 * size down; shrinks and fades with lift (min 0.45) |
| Outline | `lw = max(size * 0.04, 1.4)` px, `ink`, round joins and caps, on every part (body, hat, limbs, hands) |
| Fill | `paint()`: shade color base, then base color shifted up-left by (0.14 w, 0.10 h), optional highlight dab at (0.3 w, 0.22 h) |
| Legs | Noodle stroke in `team.shade` from `legTop` to y -0.03, round brown boot (`wood`, `woodShade`) |
| Arms | One quadratic noodle, `team.base`, width 0.052, bowed 0.22 of its length, ending in a `skin` mitten (r about 0.045) |
| Draw order | `behind`, legs, body, `bodyDecor`, arms, head, face, `hat` (knight: face over hat) |

### Proportions (rest pose)

Height and half-width are measured on the target page (pixel scan, outline included; half-width includes the arms). Heads: "heads tall" is height divided by head diameter.

| Piece | Head r | Head center y | Height (x king) | Heads tall | Body half-width | Half-width incl. arms | Shoulder y | Arm length |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Pawn | 0.17 | -0.52 | 0.77 (75%) | 2.3 | 0.18 | 0.28 | -0.29 | 0.17 |
| Knight | 0.17 | -0.54 | 0.89 (87%) | 2.6 | 0.18 | 0.45 (muzzle) | -0.32 | 0.19 |
| Bishop | 0.15 | -0.57 | 0.99 (97%) | 3.3 | 0.21 | 0.28 | -0.38 | 0.20 |
| Rook | 0.16 | -0.57 | 0.91 (89%) | 2.8 | 0.25 | 0.38 | -0.38 | 0.20 |
| Queen | 0.15 | -0.60 | 0.96 (94%) | 3.2 | 0.25 | 0.26 | -0.42 | 0.20 |
| King | 0.17 | -0.62 | 1.02 (100%) | 3.0 | 0.27 (cape 0.36) | 0.40 | -0.39 | 0.22 |

Reading the table: the pawn is a chubby toddler (2.3 heads), the bishop and queen are the tall elegant ones (over 3 heads), the king is the widest and heaviest. In the arena at `size` 70 (**Proposal**, README 8 sprite height 56 to 72 px) the pawn is 54 px and the king 71 px tall. Face and mitten sizes scale with `size`; at `size` 70 the head is about 24 px wide and `lw` is 2.8 px.

## 3. Piece sheet

Silhouette test: all six are distinct as solid ink shapes at 32 px (target section b). The weakest pair is bishop vs queen at 32 px (pointed dome vs crown spikes and side hair); the bishop's `ink` slit and the queen's hair are the tie-breakers at 64 px and up.

| Piece (tiers) | Silhouette keyword | Distinguishing feature | Height | Face | Communicates |
|---|---|---|---:|---|---|
| Pawn (1 to 8) | Acorn | Bowl-cut fringe and sprout tuft, small round bean body, `team` collar ring | 75% | Eyes at 0.10 r below center, mouth 0.52 r; fully visible | Rookie, harmless, underdog; the starting state |
| Knight (9, 10) | Horse-head hood | Long muzzle jutting right (to 0.43), floppy mane, two upright ears; face peeks under the hood | 87% | Eyes 0.32 r, mouth 0.70 r (lowered under the hood) | First promotion, fast and silly; the widest silhouette |
| Bishop (11, 12) | Tall pointed egg | Pointed mitre with the diagonal ink slit and a gold ball, `hayGold` stole down the robe | 97% | Eyes 0.10 r, mouth 0.52 r; head r 0.15 | Calm, sly cleric; tall and narrow |
| Rook (13, 14) | Tower block | Crenellated helmet, square shoulders (half-width 0.25), brick lines on the torso | 89% | Eyes 0.12 r, mouth 0.54 r | Sturdy, heavy, slow-looking; the most rectangular piece |
| Queen (15) | Crown and long hair | Gold five-point crown with team-colored jewel tips, side hair in `wood`, narrow waist, wide skirt hem | 94% | Eyes 0.10 r, mouth 0.52 r; head r 0.15 | Elegant and dangerous; the penultimate threat |
| King (16) | Wide bell with cross | Gold crown with cross, ermine collar (`parchment` and ink dots), cape wider than the body | 100% | Eyes 0.10 r, mouth 0.52 r; head r 0.17 | The finale: biggest and richest; knife tier, ends the match |

Face rules (all pieces, `face.ts`): ink dot eyes (r = `max(0.14 * head r, 0.5 lw)`) spaced 0.36 head radii from center, a single-stroke mouth, no nose, no eyebrows except the worried brows on `sweat`. Never tinted by team. Faces must survive 32 px as two dots and a curve.

## 4. Team identity

### Current state

| Element | Rule today |
|---|---|
| Team tint | Clothing only: body, collar, hat, cape lining, arms, legs (`team.base/shade/highlight`) |
| Skin | `skin` and `skinShade` only, never tinted ([DESIGN 8, Teams](../../DESIGN.md#teams-and-map-art)) |
| Neutral parts | Boots `wood`, hair `wood`, gold `hayGold`, ink |
| Cue | Hue only. Forest (P1) vs ember (P2) body fill is Y 0.087 vs 0.161, a 1.5:1 ratio |

In grayscale and simulated deuteranopia the current teams are nearly the same piece (target section e, top rows): hue is the only cue.

### Team-ID Proposal made concrete (extends [README 4](README.md#4-team-identification-beyond-hue))

Three redundant cues: **value** (ember body lighter), **shape** (rounded leaf vs angular horn/flame, visible in the silhouette) and **rim** (soft vs hard lit edge). Forest stays the darker, cooler team; ember lifts to a lighter, hotter body. Drawn with the real kit in target section (e): the overlay uses `drawCharacter` with the lifted palette plus a motif pass.

| Where | Forest (P1) | Ember (P2) |
|---|---|---|
| Body main fill | `team.p1.base` (Y 0.087) | **New token `team.p2.body`** = 50% mix of `team.p2.base` and `team.p2.highlight` (Y 0.23): 2.06:1 against forest, up from 1.54:1 |
| Body shade band | `team.p1.shade` | `team.p2.base` (the old main fill) |
| Highlight dab | `team.p1.highlight` | `team.p2.highlight` |
| Rim (lit upper-left body edge, 0.02 size inside the outline) | `team.p1.highlight`, 0.7 * lw, soft | `team.p2.highlight`, 1.0 * lw, hard |
| Motif fill | base `team.p1.highlight`, shade `team.p1.base` | base `team.p2.highlight`, shade `team.p2.shade` |
| Hem | Round (current) | Zig-zag, 4 teeth, 0.07 size deep, body fill, over the leg tops |
| Skin, face, boots, gold | Unchanged | Unchanged |

Motif per piece (pawn and rook are drawn in the target; the rest are the **Proposal** to implement in the kit PR):

| Piece | Forest: rounded, leaf | Ember: angular, flame or horn |
|---|---|---|
| Pawn | Leaf cap over the fringe, tip curling up and right (to y -0.87) | Two swept horns at the temples (to y -0.88, x +-0.30) |
| Knight | Leaf-shaped ears, round mane tip | Notched ear tips, flame-shaped mane |
| Bishop | Round leaf at the mitre tip, ball stays | Forked mitre tip |
| Rook | Three leaf lobes on the helmet (to y -1.03) | Merlons replaced by five flame spikes (to y -1.02) |
| Queen | Crown points rounded to leaf tips | Crown points sharpened, deeper notches |
| King | Scalloped cape hem | Zig-zag cape hem, horns folded into the crown notches |

Acceptance (README 4): in the target's deuteranopia and grayscale views a viewer names the team of every piece at 64 px height. Value check: the main-fill ratio is at least 2:1 and motif shapes stay visible when the character is filled solid ink (the motif must change the silhouette).

## 5. Expressions

Kit expressions (`face.ts`, `pose.ts`), triggers from [DESIGN 8, Characters](../../DESIGN.md#characters) and [Chess](../../DESIGN.md#chess):

| Expression | Face | Trigger | Set by |
|---|---|---|---|
| neutral | Dot eyes, small smile arc | Idle, waiting, default | `restPose`, `idlePose` |
| wince | `> <` squeezed eyes, zig-zag mouth | Taking a hit | `hitPose` (progress under 0.9) |
| grin | Dot eyes, filled wide mouth with `blight.emberRed` tongue | Kill, capture, victory | `withExpression` |
| sweat | Worried brows, down-curved mouth, two `parchment` drops on the left | Low HP, being in check | `withExpression` |
| fumble | Askew white eyes looking down, tongue out | Reload, empty magazine | `withExpression` |

Proposals (drawn as overlays in the target, not in the kit):

| Expression | Face | Trigger | Notes |
|---|---|---|---|
| ko | `x x` eyes (ink strokes over a skin patch), neutral mouth | Death poof, loser in the victory slump, checkmated king | Shown 1 to 2 frames at the start of death; also the loser's idle |
| dizzy | Spiral eyes, 2 turns | First 600 ms after respawn, post-checkmate shake | Spiral rotates 1 turn per 600 ms (reduced motion: static) |

Rules: one expression at a time; expression changes on the frame of the event (never delayed by an animation); a face never leaves the head circle except sweat drops; expressions must be told apart at 64 px (target section c).

## 6. Animation states

Timing ties to [README 9](README.md#9-animation-principles). `pose.ts` functions take progress 0..1 and are pure; the durations below are the **Proposal** for callers (the kit has no clock). "sy" is `squashY` (`squashX = 1/sy`). All times in ms; "exists" means a `pose.ts` function already produces the pose, otherwise the state is a **Proposal** to add.

| State | Duration | Loop | Key poses (progress or time: sy / other) | Kit |
|---|---|---|---|---|
| idle | 3200, blink 130 every 3.4 to 5.4 s | loop | breathe sy 0.97 to 1.03 (+-3%), lean +-0.02 rad, desync by seed | exists: `idlePose(t, seed)` |
| hop (chess move) | 700 | once | 0 rest; 0.18 (126 ms) sy 0.78 anticipation; 0.30 (210 ms) sy 1.15 launch; air 0.22 to 0.72 (350 ms), lift 0.2 * size; 0.78 (546 ms) sy 0.82 landing; 0.90 sy 1.04; 1.0 rest | exists: `hopPose(p)` |
| hit | 600 | once | 0.10 (60 ms) sy 0.70, wince, lean -0.2 rad peak; 0.30 (180 ms) sy 1.08; 0.55 sy 0.97; wince until 0.9 (540 ms) | exists: `hitPose(p)` |
| run | 560 loop (2 steps of 280) | loop | Step contact sy 0.95, mid-stride sy 1.04, bob 0.03 * size via `lift`, lean 0.12 rad toward screen-x velocity, `aim` stays on the cursor | Proposal: `runPose(t, vx)` |
| aim | continuous | n/a | `aim` = angle of mouse in screen space; arms converge on the grip ([section 7](#7-weapon-hold)); idle breathing continues | exists: `pose.aim`, Proposal: converge |
| fire recoil | 90 | once | 0 to 0.2 kick back along aim 0.04 * size, sy 0.96, 0.2 to 1 ease back; scaled by weapon damage (README 10) | Proposal: `recoilPose(p, strength)` |
| reload | weapon reload time, min 400 | once | Anticipation 80 ms (sy 0.94), fumble face, arms down, small lift-hop at 60% (0.04 * size), 100 ms settle | Proposal: `reloadPose(p)`; `fumble` face exists |
| death / poof | 600 | once | 0 to 0.15 (90 ms) stretch sy 1.2, KO eyes; 0.15 to 0.55 flatten to sy 0.15, widen; 0.55 to 1 poof puff and fade | Proposal: `deathPose(p)` |
| respawn | 500 | once | Pop in at base: sy 0.1 to 1.2 (overshoot) to 1.0, dizzy face for the first 600 ms | Proposal: `spawnPose(p)` |
| tier-up | 700 | once | 0 to 0.2 crouch sy 0.8; 0.2 to 0.4 jump stretch sy 1.2, lift 0.15; body swaps to the new piece at 0.4 behind a star burst; land sy 0.85; grin | Proposal: `tierUpPose(p)` |
| knife lunge | 260 | once | 0 to 0.25 (65 ms) wind-up lean -0.15 rad, sy 0.92; 0.25 to 0.5 lunge 0.3 * size forward along aim, sx 1.15; 0.5 to 1 recover | Proposal: `lungePose(p, dir)` |
| chess hop | 700 | once | = hop | exists |
| capture (victim) | 600 | once | = death/poof but flattens at the board scale, no KO face | Proposal |
| capture (killer) | 450 | once | Small hop: lift 0.1, sy 0.85, 1.12, 0.92, 1.0, grin | Proposal: scaled `hopPose` |
| check sweat | continuous while in check | loop | sweat face, shake x +-0.01 * size at 8 Hz, drops | Proposal: `sweat` face exists, shake does not |
| checkmate (king) | 1500 | once | 0 to 0.2 shake, 0.2 to 0.5 stretch and spin 0.15 rad, then flat slump (sy 0.6, lean 0.3), KO face | Proposal |
| victory / slump | 1200 / loop | once, then loop | Winner: 2 hops, grin, loops idle with grin. Loser: slump (sy 0.88, lean 0.15, sweat or KO face), idle at half amplitude | Proposal: `slumpPose` (victory = scaled `hopPose`) |

### Run: 8 directions under the view rotation

- One front-facing sprite serves all eight directions. No back or side drawings (keeps the kit small; the face stays readable, which beats directional accuracy at this scale).
- Direction is read from the **screen-space** velocity, after the client's 180 degree rotation ([README 7](README.md#7-line-and-form)): `lean` = 0.12 * clamp(vx / maxSpeed, -1, 1); the stride bob uses speed; horizontal flip `facing = sign(aim.x)` for asymmetric parts (knight muzzle and mane, king cape pose).
- Moving up-screen (away) uses the same sprite with the bob a little smaller (0.7); moving down-screen (toward) a little larger (1.15). Squash never exceeds the idle-to-hit range.
- Aim is independent of movement: strafe, back-pedal and run all keep arms and weapon on the cursor.
- The knight's flip is a **Proposal** (`facing: -1 | 1` on `Pose`, applied as `ctx.scale(-1, 1)` before the parts draw).

## 7. Weapon hold

All of this is a **Proposal**, in units of `size` from the character origin (coordinate with the weapons chapter). The kit today only reaches both arms toward `pose.aim`, splayed 0.4 rad apart (`ARM_SPLAY`).

| Item | Value |
|---|---|
| Aim pivot P | (0, shoulder y of the piece), e.g. pawn (0, -0.29), king (0, -0.39) |
| Grip point G | P + 0.28 * (cos aim, sin aim), in front of the chest |
| Rear hand | P + 0.16 * (cos aim, sin aim) (two-handed guns), mitten radius unchanged |
| Weapon sprite | Origin at G, rotated by `aim`; if cos(aim) < 0 flip vertically (`scale(1, -1)`) so the sprite is never upside down |
| Muzzle M | P + (0.28 + weapon length) * (cos aim, sin aim); weapon length 0.2 (knife) to 0.63 (bazooka/sniper) of `size`, i.e. 14 to 44 px at size 70 ([README 8](README.md#8-scale-and-units)) |
| Draw order | Aiming away from the viewer (sin(aim) < -0.3): weapon behind the body (after `behind`); otherwise over body and arms, under the face |
| Invariants | Muzzle M is computed from rest geometry (ignores lean, squash, lift) so bullets never visually shift; animation moves the sprite, never M |

Open question for the weapons chapter: bullets travel on the ground plane through the collision center while M sits 0.3 size above it. Either blend the bullet sprite from M down to the ground ray in about 80 ms, or draw it at M height (this chapter does not decide). Target section (f) shows P (line start), G (dot) and the weapon axis for 8 aims; the arms there are the current kit's, not yet converged.

## 8. Do, don't and review checklist

| Do | Don't |
|---|---|
| Change the silhouette for a new piece or team motif; test solid ink at 32 px | Change only color or interior detail |
| Keep the face as dot eyes, one mouth stroke | Add detailed eyes, noses, teeth that vanish at 32 px |
| Squash with volume preserved (`sx = 1/sy`) | Scale only one axis |
| Run squash and anticipation from the ground point | Move the origin, collision circle or muzzle with animation |
| Tint clothing only; use `team.*` tokens | Tint skin, hair, boots; hardcode hex |
| Use the seeded `hash()` for wobble | `Math.random`, per-frame jitter |
| Keep ornament gold (`hayGold`) the same on both teams | Recolor gold per team; it would compete with team ID |
| Put the joke in the face and squash | Add gore, blood, or full-screen flashes on KO |

Character review checklist (adds to [README 14](README.md#14-art-review-checklist)):

- [ ] Solid-ink silhouette at 32 px is distinct from the other five pieces, both teams
- [ ] Team named correctly in grayscale and deuteranopia at 64 px
- [ ] Height matches the table in section 2 (within 3%) and the king is the tallest
- [ ] Ground point at (0, 0); shadow present and shrinks with lift
- [ ] Outline `lw = max(0.04 * size, 1.4)`, `ink`, round joins
- [ ] Skin and face untinted; main fill is a `team.*` token
- [ ] Every new state has anticipation, overshoot, settle, a duration, and loop or one-shot
- [ ] Face changes on the event frame and reads at 64 px
- [ ] Muzzle point unchanged across the animation
- [ ] Target page updated; screenshot refreshed in `docs/art/img/characters-*.png`

## 9. Open decisions

| # | Proposal | Section | Needs |
|---:|---|---|---|
| 1 | Add `team.p2.body` token (value-lifted ember) and the rim, motif and hem cues for all six pieces | 4 | **Adopted**: `team.p2.body`, `drawCharacter` (rim, motifs, hem), plus a parchment halo outside the outline (environment E7) |
| 2 | **Adopted** (`POSE_MS`). Hop 700 ms and hit 600 ms loops. Hit: README says about 80 ms squish and 250 settle (about 330 total); `HIT_SQUASH` peaks at progress 0.1, so 80 ms needs 800 ms. 600 ms (peak at 60 ms) is the compromise; owner picks | 6 | Owner or playtest |
| 3 | New `pose.ts` functions: `runPose`, `recoilPose`, `reloadPose`, `deathPose`, `spawnPose`, `tierUpPose`, `lungePose`, `slumpPose` | 6 | **Adopted** |
| 4 | `facing` on `Pose` (flip for knight muzzle, cape) | 6 | **Adopted** (knight only; the cape is symmetric) |
| 5 | `ko` and `dizzy` expressions | 5 | **Adopted** |
| 6 | Weapon hold: pivot P, grip 0.28, rear hand 0.16, converging arms, muzzle invariant | 7 | Weapons chapter |
| 7 | Arena `size` 70 (pawn 54 px, king 71 px) | 2 | README open decision 6 |
