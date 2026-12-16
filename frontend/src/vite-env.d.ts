/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** WebSocket URL of the game server, e.g. wss://<project>.suga.run. Unset in local dev. */
  readonly VITE_WS_URL?: string;
}
