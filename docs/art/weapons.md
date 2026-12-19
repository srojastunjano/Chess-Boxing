# Art Bible: Weapons and VFX

Chapter of the [Art Bible](README.md). Covers the 16 weapon sprites, projectiles, muzzle flashes, hit splats and hit feedback. Stats come from [`types/weapons.ts`](../../types/weapons.ts) (starting values, tuned in playtests); behaviors from [DESIGN 5](../../DESIGN.md#5-weapons); visual goals from [DESIGN 8, Weapons and effects](../../DESIGN.md#weapons-and-effects). Pillars, readability ranks, palette, scale and the juice budget are in the [core chapter](README.md) and not repeated here. New rules are labelled **Proposal** and collected in [Open decisions](#10-open-decisions).

## 1. Weapon design language

The ladder is the story: the player starts with scrappy toys and ends with a knife. A weapon's size, material and craft tell the viewer where it sits on the ladder before any number does.

| Tier group | Piece | Feel | Silhouette | Materials (tokens) |
|---|---|---|---|---|
| 1 to 8 | pawn | Scrappy, toy-like, hand-me-down | Chunky, short (20 to 36 px), one idea per gun (cylinder, spring, V, rings) | `wood`, `blight.charredGray`, `earth.moss` (toy), a little `earth.hayGold` |
| 9 to 10 | knight | Crafted, soldier issue | Long, clean lines, carry handle or scope | Iron and `wood` furniture, `earth.hayGold` fittings |
| 11 to 12 | bishop | Crafted, specialist | Extreme proportion: drum and bipod (LMG), huge scope (sniper) | Iron, `hayGold` rings, one `blight.moltenOrange` lens |
| 13 to 14 | rook | Arcane, heavy | Fat, rounded, ornamented: coils and crystal; drum and bell | `hayGold` shells, `blight.moltenOrange` crystal, iron |
| 15 | queen | Absurdly big | Biggest sprite (44 x 25 px), a brass crown on the tube | Iron tube, `hayGold` crown and rims |
| 16 | king | The knife | Smallest (14 x 10 px): tiny and terrifying | Cream blade, `hayGold` guard, `wood` handle |

Rules:

- **Silhouette first**: all 16 read as different shapes in solid black at 48 px (see the sheet, right-hand icons). Distinguishing ideas are listed in the [table](#3-the-sixteen-weapons); a new weapon needs its own.
- **Shape language** follows [README section 5](README.md#5-shape-language): round and soft for toys (Boing bulb), blocky for service guns, angular only for the crystal and the crown.
- **Materials** are palette tokens with one shade band (lower 40% of the shape, the `shade` token) and a 30% `parchment` highlight on the upper 20%; the ink outline is `max(1.4 px, 4.5% of the weapon length)`. No gradients.
- **Team tint rule (Proposal)**: team color appears only on one accent per weapon (a grip wrap, stripe or ring, about 10% of the area) using `team.*.base` and `shade`. The weapon body is never team-colored, so a gun passed between teams (or shown in a neutral HUD) stays the same gun. The accent must sit on the side facing the viewer.
- **Skin** on hands is the character's; the weapon never recolors it.

## 2. Sprite spec

Sprites are drawn procedurally by `drawWeapon(ctx, index, size, team, anchor)` (`frontend/src/art/weapons/draw.ts`, driven by the part lists in `frontend/src/art/weapons/specs.ts`; `muzzlePoint(index, size, aimRad)` gives the muzzle offset from the grip for tracers (W7)). Same function for the arena (in hand), the HUD and screens.

![Weapon sheet: 16 sprites at 3x, 48 px HUD icons and silhouettes](img/weapons-sheet.png)

**Sprite contract (Proposal).** Authored in a box of `w x h` px at design scale (16 px = `PLAYER_RADIUS`), origin top-left, weapon aiming along +x:

```ts
interface WeaponSprite {
  w: number; h: number;             // box, px at 1600x800 design scale
  grip: [number, number];           // where the hand holds it, box coordinates
  muzzle: [number, number];         // where flashes, tracers and beams start, box coordinates
}
```

| Anchor | Rule |
|---|---|
| Grip | On the grip or the point the off-hand and main hand average to. Draw the weapon translated by `-grip`, rotated by the aim angle |
| Hand point on a character | `hand = (0, shoulder.y) + armLen * cos(0.4) * (cos aim, sin aim)`, all times `size` (the kit's arms splay 0.4 rad either side of `aim`, so their mean is on the aim line). Uses `PIECE_SPECS` from `frontend/src/art/pieces.ts` |
| Muzzle | World muzzle = `hand + R(aim) * (muzzle - grip)`. Flash, beam and tracer start here, never at the character center |
| Draw order | Character, then weapon over the hands, then projectiles and VFX |

| # | Weapon | Box `w x h` px | In `PLAYER_RADIUS` | `grip` | `muzzle` |
|--:|---|---|---|---|---|
| 1 | Pistol | 20 x 14 | 1.25 | [6, 10] | [20, 3] |
| 2 | Revolver | 24 x 15 | 1.5 | [6, 10] | [24, 4] |
| 3 | Boing Blaster | 25 x 16 | 1.6 | [6, 11] | [25, 6.5] |
| 4 | Boomerang Gun | 24 x 16 | 1.5 | [8, 11] | [24, 7.5] |
| 5 | Submachine Gun | 24 x 18 | 1.5 | [7, 9] | [24, 4.2] |
| 6 | Pump Shotgun | 36 x 14 | 2.25 | [10, 9] | [36, 4.8] |
| 7 | Double-Barrel Shotgun | 34 x 14 | 2.1 | [9, 9] | [34, 4.8] |
| 8 | Burst Rifle | 32 x 16 | 2 | [10, 10] | [32, 4.7] |
| 9 | Assault Rifle | 36 x 17 | 2.25 | [12, 11] | [36, 4.8] |
| 10 | Marksman Rifle | 40 x 16 | 2.5 | [12, 11] | [40, 7.3] |
| 11 | Light Machine Gun | 40 x 20 | 2.5 | [14, 10] | [40, 6.1] |
| 12 | Sniper Rifle | 44 x 17 | 2.75 | [13, 11] | [44, 8] |
| 13 | Laser Gun | 28 x 20 | 1.75 | [8, 13] | [28, 8] |
| 14 | Grenade Launcher | 34 x 20 | 2.1 | [12, 14] | [34, 7] |
| 15 | Bazooka | 44 x 25 | 2.75 | [20, 19] | [44, 12] |
| 16 | Knife | 14 x 10 | 0.9 | [2.5, 5] | [14, 5] |

Lengths match the core chapter's 14 px (knife) to 44 px (bazooka, sniper) range.

**HUD icon variant.** The icon is the same sprite drawn centered (`anchor: "center"`) at 38 to 40 px inside a 48 px wood plaque with a 3 px ink border. The silhouette is the contract: if the solid-black version is ambiguous the sprite is redrawn, not the icon. The plaque, not the weapon, carries state (ammo ring, selection, section 6).

## 3. The sixteen weapons

Values derived from the real stats. Rules used:

- **Trail length** = `projectileSpeed * 0.02 s` (20 ms of travel), so faster rounds draw longer streaks. Exceptions that need to show their path: Boing Blaster 0.08 s, Boomerang 0.3 s (curved), Grenade 0.05 s, Bazooka 0.08 s (flame).
- **Muzzle flash radius** = `6 + 0.3 * min(damage, 60)` px; frames from damage (section 5).
- **Hit splat radius** = `7 + 0.4 * min(damage, 60)` px at full growth.

| # | Weapon (piece) | Silhouette keyword | Key shapes and colors | Projectile (core, color, trail) | Muzzle flash (radius, frames) | Hit splat | Sound shape (audio pass) |
|--:|---|---|---|---|---|---|---|
| 1 | Pistol (pawn) | Boxy slide | Iron slide, wood grip, brass muzzle cap | Bullet 5 px, `hayGold`, 18 px | 9 px, 1 | Star 11 px, `hayGold` | Short dry "pap" |
| 2 | Revolver (pawn) | Big cylinder | Brass cylinder, iron hammer, long barrel | Bullet 6 px, `parchment`, 20 px | 9.6 px, 1 | Star 12 px, `parchment` | Heavier "pak", cylinder tick on reload |
| 3 | Boing Blaster (pawn) | Bulb, spring, bell | `earth.moss` bulb, iron spring, brass bell | Squiggle 7 px, `moltenOrange`, 56 px | 8.4 px, 1 | Star 10 px, `moltenOrange`; spark per bounce | Rubber "boing", pitch up each bounce |
| 4 | Boomerang Gun (pawn) | Wooden V | Wood V body, iron muzzle, brass hinge | Spinning V 8 px, `hayGold`, curved 180 px | 9 px, 1 | Star 11 px, `hayGold` | "Whoop" with a vibrato tail |
| 5 | Submachine Gun (pawn) | Box with long mag | Iron box, long mag, `hayGold` sight | Bullet 5 px, `parchment`, 40 px | 8.4 px, 1 | Star 10 px, `parchment` | Rapid "tk-tk-tk" |
| 6 | Pump Shotgun (pawn) | Stock and fat pump | Wood stock, brass receiver, belly forend | 5 pellets 5 px, `hayGold`, 20 px | 10 px, 1 | Star 13 px, `hayGold` | "Chk-BOOM", pump rack on reload |
| 7 | Double-Barrel (pawn) | Two stacked barrels | Twin iron barrels, brass bands, hinge | 3 pellets 5 px, `hayGold`, 20 px | 9 px, 1 | Star 11 px, `hayGold` | Two close "BOOM" |
| 8 | Burst Rifle (pawn) | Three rings | Iron body, three brass rings, curved mag | Bullet 6 px, `moltenOrange`, 24 px | 10.5 px per round, 1 | Star 13 px, `moltenOrange` | Triple "br-r-rap", rising |
| 9 | Assault Rifle (knight) | Carry handle, curved mag | Iron body, wood furniture, brass handle | Bullet 6 px, `parchment`, 26 px | 13.5 px, 2 | Star 17 px, `parchment` | Punchy "dak-dak" |
| 10 | Marksman Rifle (knight) | Scope on wood | Wood receiver and stock, brass scope | Bullet 7 px, `hayGold`, 34 px | 13.5 px, 2 | Star 17 px, `hayGold` | Single hard crack |
| 11 | Light Machine Gun (bishop) | Drum and bipod | Brass drum, shroud, iron bipod | Bullet 6 px, `hayGold`, 26 px | 12 px, 2 | Star 15 px, `hayGold` | Chugging "dug-dug-dug" |
| 12 | Sniper Rifle (bishop) | Huge scope, long barrel | Iron scope with `moltenOrange` lens, brass muzzle brake | Bullet 8 px, `parchment`, 38 px | 18 px, 3 | Star 23 px, `parchment` | Big crack, long echo |
| 13 | Laser Gun (rook) | Crystal ray-gun | Brass body, crystal orb and barrel, coils | Beam 5 px core, `moltenOrange` with `parchment` core, 90 ms | 9.6 px, 1 | Zap, 5 spikes, 12 px | Rising "pew" chirp |
| 14 | Grenade Launcher (rook) | Fat tube, drum, bell | Iron tube, brass drum and bell | Ball 12 px, `hayGold`, fuse spark, 35 px | 16.5 px, 3 | Puff 21 px plus 90 px ring | Hollow "thunk", then boom |
| 15 | Bazooka (queen) | Crown on a huge tube | Iron tube, brass crown and rims, `moltenOrange` shell tip | Shell 16 px, `emberRed` body, `parchment` nose, flame 40 px | 24 px, 4 | Puff 31 px plus 50 px ring | Whoosh, deep boom |
| 16 | Knife (king) | Dagger | Cream blade, brass guard, wood handle | Swipe arc, radius 40 px, `parchment` | none | Slash X, 31 px | Quiet "shk" |

Notes:

- Pellets (6, 7) are drawn as one 5 px round each, so five pellets cost five draws; the fan is part of the read (section 4).
- The Laser beam and Knife swipe are instant, so the "projectile" column describes the effect, not a moving object.
- Colors are chosen to beat the ground band ([README section 3](README.md#3-arena-readability-hierarchy)): every projectile core is `hayGold`, `parchment` or `moltenOrange`, brighter than any ground token. Neighbouring tiers vary core color and size so a viewer can tell Pistol from Revolver from SMG rounds.

## 4. Behavior visuals

![Preview lane, Boing Blaster: squiggle round after the second bounce, spark on the wall](img/weapons-lane-boing.png)
![Preview lane, Bazooka: splash ring, puff and damage number at impact](img/weapons-lane-bazooka.png)

The two screenshots come from the live preview lane (a looping shot on a 720 px strip with real speeds, spread, bounces and radii, scrubbable and slow-mo). The lane ships in a follow-up PR (branch `art/weapons-lane`); the numbers below are what it draws.

| Behavior | Visual rule | Numbers |
|---|---|---|
| Boing bounce | Round squashes along its travel, spark on the wall, squiggle keeps wiggling | Squash `0.7` for 100 ms, spark 160 ms (12-point `hayGold` star with `parchment` core, 16 px), up to `bounces` (3); the 4th wall kills it with a puff splat |
| Boomerang curve | Spinning V; trail follows the curved path | Turn `3.5 rad/s` at 600 px/s means a circle of radius `v / w = 171 px`; one lap takes 1.8 s, range 1200 px is 2 s, so it nearly returns to the shooter. Trail samples the last 0.3 s |
| Burst cadence | Three rounds in a row, each with its own small flash, evenly spaced | 70 ms apart (`burstIntervalMs`), about 84 px apart at 1200 px/s, one ammo each |
| Shotgun fan | Pellets leave on a fan, never as one blob | Pump: 5 pellets over `0.35 rad` (+-0.175); Double-Barrel: 3 over `0.25 rad`. About +-70 px wide at 400 px |
| Splash ring | Dashed `parchment` ring plus a 30% `moltenOrange` disc at the **true** blast radius, growing in 120 ms, fading by 500 ms | Grenade 90 px, Bazooka 50 px. The server adds `PLAYER_RADIUS` (16) when testing a player, so a player whose body touches the ring is hit; the ring itself is not enlarged (**Proposal**) |
| Laser beam | Hitscan line from the muzzle to the first thing hit; `ink` rim, `moltenOrange` body, `parchment` core; thins to 0 | 90 ms, 7 px at full width (**Proposal**) |
| Knife swipe | Crescent sweeping the facing cone, hit lands mid-swipe | Radius `40 px` (the weapon's `range`), arc `+-60 deg` (`KNIFE_FACING_HALF_ANGLE_RAD`), 140 ms, hit at 70 ms (**Proposal**) |
| Projectile hit | Splat on the contact point, damage number above the victim, victim squash | Splat 260 ms, number 700 ms (section 5) |

Tracers begin at the weapon's muzzle point. The authoritative spawn position is the server's; the visual offset is at most 44 px (**Proposal**: confirm with the netcode owner that tracers may start at the muzzle).

## 5. Hit feedback and juice

Ties to [README section 10](README.md#10-vfx-and-juice-budget): this section is the weapon-side detail.

| Damage (per hit or pellet) | Weapons | Flash frames (16 ms) | Victim squash | Splat | Shake | Number size |
|---|---|---:|---:|---|---|---:|
| 8 to 15 | 1 to 8, 13 | 1 | 0.85 | Small | none | 16 px |
| 16 to 25 | 9, 10, 11 | 2 | 0.75 | Medium | 2 px, 80 ms | 20 px |
| 26 to 40 | 12, 14 | 3 | 0.70 | Large | 4 px, 120 ms | 24 px |
| 60 and kills | 15, 16 | 4 plus ring | 0.65 | Splash, ink burst | 6 px, 180 ms | 30 px |

The bands extend the core table; the in-between edges (16 to 19, 26 to 34) are **Proposals**.

| Element | Spec |
|---|---|
| Damage number | Luckiest Guy, size per table, `hayGold` (under 35 damage) or `moltenOrange` (35 and over), 4 px `ink` stroke. Pops to 1.25x in the first 20% of its life, rises 28 px with ease-out, fades over the last 30%. Life 700 ms. Knife shows `KO!` at 30 px |
| Number merging (**Proposal**) | Hits on the same target within 250 ms merge into one number with the summed value, so SMG (12.5 hits/s) and shotgun pellets do not litter the screen |
| Squash flash | Victim plays the kit's `hitPose` (0.70 squish), scaled to the table's squash value; wince face for the first 90% of 400 ms. The kit's constant 0.70 is scaled by `(1 - squash) / 0.3`, which needs no kit change |
| Screen shake | `amplitude = table value * (1 - ease(t / duration))`, random direction per frame from a seeded hash. Cap: 6 px peak, 200 ms, no stacking above the cap; only the local player's damage and explosions within 300 px shake |
| Kill confirm | Victim flattens in a poof (puff splat in `parchment` and `moltenOrange`), killer does the small grin hop ([README section 9](README.md#9-animation-principles)), number shows the final hit. Projectile kills never end the match; the knife kill shows `KO!` and uses the finale banner |
| Tier-up flourish (**Proposal**) | New weapon pops in the hand: scale 0 to 1.15 to 1 in 200 ms, a brass ring (`hayGold`, radius 24 px) expands and fades in 3 frames, the HUD plaque flips over in 200 ms |
| Reduced motion | Shake off; flash length and opacity halved; squash amplitude halved; damage numbers appear in place (no pop, no rise) and fade in 400 ms; tier-up is a 120 ms crossfade; boomerang spin and Boing squiggle stop (static shape) |

Information is never carried by shake alone: every hit also has a splat and a number.

## 6. Reload and ammo states

Also used by the HUD. Magazines range from 1 (Bazooka) to 60 (LMG); reloads from 1200 ms to 3200 ms; the knife has neither.

| State | Trigger | In hand | HUD (icon plaque) |
|---|---|---|---|
| Ready | Ammo above 25% | Idle, weapon level | Plain plaque, ammo shown |
| Firing | A shot | Muzzle flash at the muzzle point; the weapon does not move (animation never moves the muzzle, [README section 9](README.md#9-animation-principles)) | Number ticks down |
| Low | Ammo at or below 25% (rounded up) | Slight droop | Count turns `emberRed` **and** gains a "!" badge |
| Empty | Magazine 0, trigger pulled | Dry-fire click: tiny `charredGray` puff at the muzzle | Plaque shakes 2 px for 80 ms, "CLICK" label |
| Reloading | Reload started | Weapon tilts 25 degrees down, character wears the fumble face ([README section 9](README.md#9-animation-principles)); never hides the aim line | Radial sweep around the plaque for `reloadMs`, ink outline; pips refill in order |
| Burst cut | Magazine ends mid-burst | Remaining rounds dropped, no extra flash | Count 0, reload starts |

Ammo readout per weapon (**Proposal**): pips for magazines of 12 or fewer (Pistol 12, Boing 10, Boomerang 8, Revolver 6, Pump 6, Marksman 10, Laser 10, Sniper 5, Grenade 4, Double-Barrel 2, Bazooka 1); a number for larger ones (Burst 24, SMG 30, Assault 30, LMG 60). The Knife shows an infinity glyph and no ammo state.

## 7. Performance budget

All numbers are **Proposals**, checked against the real fire rates and ranges (live rounds per player = lifetime / fire interval).

| Item | Worst case | Budget |
|---|---|---|
| Live projectiles, one player | Burst Rifle about 10 (3 rounds, 0.83 s life, 250 ms), LMG 8, Assault 7, Boing 6 | 12 per player, **40 total** (hard cap; oldest tracers drop first) |
| Trail | 9 points per projectile | Stroked in 8 segments; no per-frame allocation (reuse a point buffer) |
| Muzzle flash | 64 ms at most | At most 8 live; one per shot, merged for SMG at 80 ms |
| Hit splats | 260 ms; SMG 12.5 hits/s means about 3 live | At most 16 live (about 8 particle-equivalents each, inside the 200-particle cap of [README section 10](README.md#10-vfx-and-juice-budget)) |
| Damage numbers | 700 ms | At most 6 live; merging above |
| Rings and beams | 500 ms and 90 ms | At most 4 and 2 |
| Draw calls per frame | 40 x (8 trail + 3 head) + effects | Below 1500 canvas ops at the cap |

Static sprites (the 16 weapons) can be rendered once per `(index, size, team)` into an offscreen canvas and blitted ([README section 13](README.md#13-procedural-pipeline-conventions)); projectiles and VFX are drawn per frame.

## 8. Weapons review checklist

- [ ] Solid-black silhouette is unique among the 16 at 48 px
- [ ] Fits the tier's feel (section 1) and the length range (14 to 44 px)
- [ ] Palette tokens only; one shade band; team color on one accent only
- [ ] `grip` and `muzzle` set; flash, beam and tracer start at `muzzle`
- [ ] Projectile core 5 to 16 px, at least 3:1 against the ground band, trail from the speed rule
- [ ] Flash and splat sized from damage; frames and shake within the cap
- [ ] Behavior visual (bounce, curve, burst, fan, ring, beam, arc) uses the real stat
- [ ] Damage number size, merge rule and reduced-motion variant present
- [ ] Ammo, low, empty and reload states shown on the HUD plaque without color alone
- [ ] Verified in `?target=weapons` and at 1366x768; sheet screenshot updated

## 9. Mismatches found

| Where | Mismatch | Handling here |
|---|---|---|
| DESIGN 5 vs `types/weapons.ts` | Pump Shotgun is "Projectile" in DESIGN 5, but `weapons.ts` has `pellets: 5, spreadRad: 0.35` | Documented per `weapons.ts` (5 pellets, fan). Owner to update DESIGN 5 |
| README section 15 | `weapons.md` is listed as planned | Update to done when this chapter merges (core chapter is outside this change) |

## 10. Open decisions

| # | Proposal | Section | Needs |
|---:|---|---|---|
| 1 | Sprite contract `{ w, h, grip, muzzle }` and the hand-anchor formula; add a `handAnchor(piece, aim)` helper to the kit | 2 | Owner; kit PR |
| 2 | Team tint on one accent per weapon, never the body | 1 | Owner |
| 3 | Trail = 20 ms of speed (with the four listed exceptions), flash and splat radius formulas | 3 | Playtest |
| 4 | Damage bands beyond the core table (16 to 19, 26 to 34), number sizes and merge window | 5 | Playtest |
| 5 | Tier-up flourish and kill-confirm timings | 5 | Owner |
| 6 | Laser beam 90 ms; knife swipe 140 ms with hit at 70 ms | 4 | Playtest |
| 7 | Tracers start at the muzzle (up to 44 px ahead of the server spawn) | 4 | Netcode owner |
| 8 | Ammo readout per weapon, low-ammo threshold 25% | 6 | Owner and HUD chapter |
| 9 | Projectile caps (12 per player, 40 total), flash/splat/number caps | 7 | Playtest |
