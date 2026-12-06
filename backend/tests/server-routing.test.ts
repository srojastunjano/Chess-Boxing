import { test } from "node:test";
import assert from "node:assert/strict";
import { WebSocket } from "ws";
import type { Message } from "../../types/index.js";
import { createServer } from "../src/server.js";

const PORT = 18931;

function connect(): Promise<{ ws: WebSocket; next: (type: string) => Promise<Message> }> {
  return new Promise((resolve) => {
    const ws = new WebSocket(`ws://localhost:${PORT}`);
    const queue: Message[] = [];
    const waiters: (() => void)[] = [];
    ws.on("message", (d) => {
      queue.push(JSON.parse(d.toString()) as Message);
      waiters.splice(0).forEach((w) => w());
    });
    const next = async (type: string): Promise<Message> => {
      for (;;) {
        const i = queue.findIndex((m) => m.type === type);
        if (i >= 0) return queue.splice(i, 1)[0]!;
        await new Promise<void>((r) => waiters.push(r));
      }
    };
    ws.on("open", () => resolve({ ws, next }));
  });
}

const send = (ws: WebSocket, type: string, payload: unknown) => ws.send(JSON.stringify({ type, payload }));

test("chessMove / gunMove / unknown type routing", async () => {
  const server = createServer(PORT);
  const w = await connect();
  const b = await connect();
  try {
    send(w.ws, "join", { roomCode: "ROUT01" });
    send(b.ws, "join", { roomCode: "ROUT01" });
    await w.next("state");

    // chessMove: illegal and malformed are rejected, legal is applied
    send(w.ws, "chessMove", { from: "e2", to: "e5" });
    await w.next("move_rejected");
    send(w.ws, "chessMove", { from: "e2" });
    assert.deepEqual((await w.next("move_rejected")).payload, { error: "Malformed chessMove" });
    send(w.ws, "chessMove", { from: "e2", to: "e4" });
    for (;;) {
      const s = (await b.next("state")).payload as { fen: string };
      if (s.fen.includes("4P3")) break;
    }

    // gunMove: routed to handleGunMove with position, or cur + direction*speed*dt
    const room = server.sessions.rooms.get("ROUT01")!;
    const match = room.match!;
    const cur = { ...match.gun!.getState(room.players[0]!.id)!.position };
    const calls: { x: number; y: number }[] = [];
    match.handleGunMove = (_id, req) => (calls.push(req), req);
    send(w.ws, "gunMove", { direction: { x: 1, y: 0 }, speed: 120, position: { x: 7, y: 8 } });
    send(w.ws, "gunMove", { direction: { x: 1, y: 0 }, speed: 120 });
    send(w.ws, "gunMove", { direction: "up", speed: 1 });
    assert.deepEqual((await w.next("move_rejected")).payload, { error: "Malformed gunMove" });
    assert.deepEqual(calls[0], { x: 7, y: 8 });
    assert.equal(calls.length, 2);
    assert.ok(calls[1]!.x > cur.x && calls[1]!.y === cur.y);

    // the old "move" type is gone
    send(w.ws, "move", { from: "e7", to: "e5" });
    assert.deepEqual((await w.next("error")).payload, { message: "Unknown message type: move" });
  } finally {
    w.ws.close();
    b.ws.close();
    server.close();
  }
});
