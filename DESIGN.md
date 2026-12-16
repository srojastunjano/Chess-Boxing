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
8. [Process](#8-process)
9. [Open questions / to tune](#9-open-questions--to-tune)
10. [Decision log](#10-decision-log)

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
- An empty magazine reloads automatically (see section 9).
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

## 8. Process

- PRs are small, modular and atomic.
- The user reviews and merges every PR. Agents never merge or deploy.

## 9. Open questions / to tune

- Projectile speeds, fire rates, magazine sizes, reload times, splash radii, knife reach and facing angle.
- Exact map art and zones (forest, ruins, plains).
- Assumption pending user confirmation: an empty magazine reloads automatically (in addition to R).
- Assumptions pending user confirmation: splash never damages the shooter; trees/rocks absorb Boing Blaster shots instead of bouncing them; each Burst Rifle round uses one round of ammo; a bounced Boing Blaster shot never damages its own shooter.

## 10. Decision log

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
