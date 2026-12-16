# Chess-Boxing Game Glossary

## Core Concepts

**Chess-Boxing**
The game: a 1v1 match alternating between rapid chess and a top-down 2D shooter. Players compete to win either game; whichever ends first (chess checkmate/timeout or gun game knife kill) wins the entire match.

**Match**
A single complete game session between two players. Runs until one player wins chess or gun game. State is in-memory, session-based.

**Phase**
A 3-minute game segment. Alternates: Chess Phase (3 min of chess play) → Gun Phase (3 min of gun game) → Chess Phase → etc.

**Chess Game**
The persistent rapid chess game (15+10 format) that continues throughout the match. Paused during gun phases; resumes during chess phases. Ends by checkmate or timeout.

**Gun Game**
The persistent weapon progression game that continues throughout the match. Frozen during chess phases; resumes during gun phases. Ends when a player reaches the knife weapon and scores a kill.

**Player / Opponent**
One of the two competitors in a match. Each player has individual chess time and gun game progression (weapon tier + kills).

## Chess Mechanics

**Rapid Chess (15+10)**
Standard FIDE rapid format: 15 minutes initial time per player, plus 10 seconds added per move. Enforced by server-authoritative time tracking.

**FEN String**
Forsyth-Edwards Notation; standard notation for chess board position. Used to serialize and restore chess game state between phases.

**Chess Time**
Individual time bank per player. Runs only during chess phases. Stored separately for each player; persists across all phases.

**Checkmate**
Chess win condition: opponent's king in check with no legal moves. Ends the entire match immediately.

**Stalemate**
Chess draw condition: opponent's king not in check but no legal moves available. If stalemate occurs, game ends and winner is determined by gun game kill count.

**Chess Timeout**
If a player runs out of time during a chess phase, they lose and the opponent wins the entire match.

## Gun Game Mechanics

**Gun Game**
Chess-themed weapon ladder, climbing from pawn to king. Players start with the pistol (tier 1); each kill advances them one tier. First to reach the knife (king tier) and score a kill wins. See DESIGN.md for the full weapon table.

**Weapon Progression**
Sequential advancement through 16 tiers, one weapon each, mapped one-to-one to the chess pieces on a side: 8 pawns, 2 knights, 2 bishops, 2 rooks, queen, king. Starts with pistol (pawn), ends with knife (king). Persistent across gun phases and respawns.

**Tier**
A player's current step on the weapon ladder (1-16). Each tier has exactly one weapon and one chess piece. Tier changes only the weapon and skin, not other stats.

**Piece Skin**
A player's appearance in the gun phase, matching the chess piece of their current tier.

**Kill Count**
Number of kills accumulated during all gun game phases. Persists across phases.

**Knife Kill**
Final win condition in gun game: reaching the knife weapon (final in progression) and scoring one kill ends the entire match.

**HP**
Player health, 100 at full. Reaching 0 HP kills the player.

**Damage**
HP subtracted by a single hit, set per weapon. The Knife is the exception: it kills instantly.

**Projectile**
A server-authoritative bullet with travel time, fired by every weapon except the Laser Gun (hitscan) and the Knife (melee). Subtracts its weapon's damage from whatever it hits (players or breakable cover).

**Hitscan**
Hit detection method: instant ray-cast from gun position in aimed direction, no projectile travel time. Used only by the Laser Gun.

**Server-Rewind / Lag Compensation**
Server receives a shot, calculates network latency, rewinds the opponent to their position at time of shot (max 200 ms), validates hit against rewound position. Applies to hitscan and to projectile hits.

**Boing Blaster**
Tier 3 weapon and the only one whose projectiles bounce off walls.

**Splash**
Area damage around a projectile's impact point (e.g. Grenade Launcher, Bazooka).

**Cover**
Obstacles on the arena that block movement and shots: stone ruin walls (indestructible, together with the map edge) and breakable trees and rocks. Collision uses axis-aligned rectangles.

**Cover HP**
Health of breakable cover: trees 40, rocks 80. Each projectile subtracts its damage. Persists for the whole match across phase switches; broken cover stays broken.

**Top-Down 2D Shooter**
The gun phase perspective, in the style of battledudes.io: top-down view, WASD to move, mouse to aim, left click to fire, R to reload. Built with Excalibur.js.

**Base**
Spawn point and home zone for each player in gun game. Two bases at opposite corners of the arena (P1 bottom-left, P2 top-right), each with a corner safe zone. Player respawns at their base when killed.

**Respawn**
When killed (0 HP) during gun game, player respawns at their base with full HP (100) and no invulnerability. Weapon tier and kill count persist across respawns.

## Networking & State

**WebSocket**
Persistent bidirectional connection between client and server. Used for all game communication: chess moves, gun game updates (60Hz), phase switches, state sync.

**Server-Authoritative**
Server validates all game actions and is the source of truth. Chess moves checked for legality; shots validated via server-side hit detection (hitscan or server-owned projectiles); phases controlled by server.

**60Hz Tick**
Gun game update frequency: 16 milliseconds per tick. Gun game state (player positions, kills, weapon tier) broadcast every 16ms.

**Event-Driven**
State managers (Chess, Gun, Match) publish state changes via pub/sub events. Other managers subscribe and update accordingly.

**Phase Switching**
Server broadcasts phase change at fixed intervals (every 3 minutes of cumulative chess play + 3 minutes gun play). Both clients sync to server's phase clock.

**Room Code**
Alphanumeric code (e.g., "ABC123") that identifies a match session. One player generates code, shares with opponent; opponent joins via code. Players connect in-memory, session-based (no database).

**Grace Period (Rejoin)**
30-second window after disconnection during which a player can rejoin. After 30 seconds, the disconnected player forfeits.

## State Management

**Chess Manager**
Tracks: board position (FEN), move history, individual player time remaining, game outcome.

**Gun Manager**
Tracks: player position, HP, weapon tier, kill count per player, projectiles, cover HP, game outcome.

**Match Manager**
Tracks: current phase (chess or gun), phase timer (3 min), overall match state, win condition, player status (active/disconnected).

## UI / UX

**Transparency**
During chess phases: opponent's gun stats (kills, weapon tier) visible. During gun phases: opponent's chess timer visible. Provides complete information to both players.

**Victory Screen**
Instant win announcement upon match end (checkmate, timeout, knife kill, or stalemate + kill count). Displays final stats and offers rematch or return to lobby.

**Rematch**
Players can immediately start a new match from victory screen (new room code, fresh state).

## Visual Design

See DESIGN.md, "Visual design", for the full spec.

**Earthy half**
The bottom-left half of the map, home of the forest team (P1): moss green, deep forest, leaf olive, soil brown, hay gold. Living trees and mossy boulders.

**Dark half**
The top-right half of the map, home of the ember team (P2): ash black, charred gray, ember red, molten orange (Mordor-like). Charred snags and obsidian-streaked rocks.

**Blight (blend)**
The gradual diagonal transition between the earthy and dark halves (grass to scorched earth, living to charred trees, ash drifting into meadow). There is no hard line; stone ruin walls along the middle act as landmarks.

**Team Palette (forest / ember)**
The color set of a team: P1 forest (white in chess) and P2 ember (black in chess), each with base, shade and highlight. It tints clothing and base, never the face or skin. Tokens live in `types/palette.ts`.

**Tier Ladder**
The 16-slot HUD display (8 pawns, 2 knights, 2 bishops, 2 rooks, queen, king) showing both players' weapon tier progress.

**HUD Strip**
The persistent bar on top of the screen in both phases: two nameplates and the center phase banner.

**Nameplate**
A painted sign in the HUD strip showing a player's current-tier piece portrait, kill count and chess clock.

**Phase Banner**
The center element of the HUD strip showing the current phase and round timer. Also the large "ROUND - GUN!" / "ROUND - CHESS!" banner shown during the ~1.5 s phase transition.

**Mood Arc (World Darkening)**
The visual tint of the world: each phase has its own tint (chess golden hour, gun uncanny dusk), and the whole world darkens smoothly with the highest tier either player has reached, capped short of black. The king/knife tier has a dedicated eerie finale.

**Character Kit**
The shared procedural drawing code for the six piece characters (silhouettes, faces, team palettes, squash-and-stretch poses), reused by the chess board, the arena, the HUD and the screens.

## Infrastructure

**Deployment**
- Frontend: Vercel (React + chessboard.js UI)
- Backend: Suga (Node.js + WebSocket server; one always-on instance, since matches live in memory)
- Database: None (in-memory, session-based for MVP)
- Architecture: Single server, all matches in-memory

**Tech Stack**
- Language: TypeScript
- Frontend Framework: React
- Backend Runtime: Node.js
- Game Engine (Gun Game): Excalibur.js
- Chess Logic: chess.js
- Chess UI: chessboard.js
- Communication: WebSocket
