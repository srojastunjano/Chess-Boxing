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
}

export interface GameState {
  matchId: string;
  phase: Phase;
  players: [Player, Player];
  fen: string;
  gunState: { p1: GunPlayerState; p2: GunPlayerState };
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
