import assert from "node:assert/strict";
import { once } from "node:events";
import { afterEach, test } from "node:test";
import { WebSocket } from "ws";
import type { AddressInfo } from "node:net";
import { createServer, parseAllowedOrigins, type GameServer } from "../src/server.js";

let server: GameServer | undefined;
afterEach(() => server?.close());

async function opens(origin: string): Promise<boolean> {
  await once(server!.wss, "listening");
  const { port } = server!.wss.address() as AddressInfo;
  const ws = new WebSocket(`ws://127.0.0.1:${port}`, { origin });
  // once() rejects when the socket emits "error" (e.g. the server's 401 on a rejected origin).
  const opened = await once(ws, "open").then(
    () => true,
    () => false,
  );
  ws.close();
  return opened;
}

test("an allowed origin can connect", async () => {
  server = createServer(0, 50, ["https://chess-boxing.example"]);
  assert.equal(await opens("https://chess-boxing.example"), true);
});

test("a disallowed origin is rejected", async () => {
  server = createServer(0, 50, ["https://chess-boxing.example"]);
  assert.equal(await opens("https://evil.example"), false);
});

test("no allowlist accepts any origin (local dev)", async () => {
  server = createServer(0, 50);
  assert.equal(await opens("https://anything.example"), true);
});

test("parseAllowedOrigins splits, trims and ignores empties", () => {
  assert.equal(parseAllowedOrigins(undefined), undefined);
  assert.equal(parseAllowedOrigins(""), undefined);
  assert.deepEqual(parseAllowedOrigins(" https://a.example , https://b.example,"), [
    "https://a.example",
    "https://b.example",
  ]);
});
