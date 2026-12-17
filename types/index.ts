export interface Player {
  id: string;
  color?: "w" | "b";
  weaponTier: number;
  kills: number;
  chessTimeMs: number;
}

export type Phase = "chess" | "gun";

export interface Vec2 {
  x: number;
  y: number;
}

export interface GunPlayerState {
  position: Vec2;
  weaponTier: number;
  killCount: number;
  alive: boolean;
  hp: number;
  /** Rounds left in the current weapon's magazine (Infinity serializes as null for the knife). */
  ammo: number;
  reloading: boolean;
  /** Remaining spawn protection in ms (counts down from BASE_PROTECTION_MS; 0 once expired, wherever the player stands). */
  protectionMs: number;
}

/** A projectile in flight, as broadcast to clients. */
export interface ProjectileState {
  id: number;
  x: number;
  y: number;
  weaponTier: number;
}

export interface GameState {
  matchId: string;
  phase: Phase;
  players: [Player, Player];
  fen: string;
  gunState: { p1: GunPlayerState; p2: GunPlayerState };
  /** Current HP of each breakable cover by cover id (persists for the whole match). */
  coverHp: Record<number, number>;
  /** Projectiles currently in flight (frozen during chess phases). */
  projectiles: ProjectileState[];
  /** Radius of the safe circle around the arena center while the blight is closing in; null when there is none. */
  blightRadius: number | null;
}

/** Server -> client 'state' payload. whiteTime/blackTime are chess clocks in ms. */
export type StatePayload = GameState & {
  playerColor: "w" | "b" | "p1" | "p2";
  whiteTime: number;
  blackTime: number;
};

export interface Message<T extends string = string, P = unknown> {
  type: T;
  payload: P;
}

/** Server -> client 'joined' payload. `token` is a secret for rejoining after a dropped connection. */
export interface JoinedPayload {
  playerId: string;
  token: string;
  roomCode: string;
  color: "w" | "b";
}

/** Client -> server 'join' payload. Send `token` to resume a match as the same player. */
export interface JoinPayload {
  roomCode: string;
  token?: string;
}

/** Server -> client 'ping' and client -> server 'pong' payload; `t` is echoed back unchanged. */
export interface PingPayload {
  t: number;
}

/** Client -> server 'chessMove' payload. */
export interface ChessMovePayload {
  from: string;
  to: string;
}

/** Client -> server 'gunMove' payload. `position` is the client's predicted position. */
export interface GunMovePayload {
  direction: Vec2;
  speed: number;
  position?: Vec2;
}
