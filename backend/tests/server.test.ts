import assert from "node:assert/strict";
import { once } from "node:events";
import { afterEach, describe, it } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { WebSocket } from "ws";
import type { AddressInfo } from "node:net";
import type { JoinedPayload, Message } from "../../types/index.js";
import { createServer, oneWayLatencyMs, type GameServer } from "../src/server.js";
import { MAX_REWIND_MS } from "../src/services/GunGameService.js";

const ROOM = "ABC123";

class TestClient {
  readonly received: Message[] = [];
  private constructor(
    readonly ws: WebSocket,
    pongDelayMs: number, // negative = never answer pings
  ) {
    ws.on("message", (data) => {
      const m = JSON.parse(data.toString()) as Message;
      this.received.push(m);
      if (m.type === "ping" && pongDelayMs >= 0) {
        setTimeout(() => {
          if (ws.readyState === WebSocket.OPEN) this.send("pong", m.payload);
        }, pongDelayMs);
      }
    });
  }

  static async connect(port: number, pongDelayMs = 0): Promise<TestClient> {
    const ws = new WebSocket(`ws://127.0.0.1:${port}`);
    await once(ws, "open");
    return new TestClient(ws, pongDelayMs);
  }

  send(type: string, payload: unknown): void {
    this.ws.send(JSON.stringify({ type, payload }));
  }

  async waitFor(type: string, from = 0): Promise<Message> {
    for (let i = 0; i < 200; i++) {
      const m = this.received.slice(from).find((x) => x.type === type);
      if (m) return m;
      await sleep(10);
    }
    throw new Error(`timed out waiting for ${type}`);
  }
}

let server: GameServer | null = null;
const clients: TestClient[] = [];

async function start(): Promise<number> {
  server = createServer(0, 50);
  if (!server.wss.address()) await once(server.wss, "listening");
  return (server.wss.address() as AddressInfo).port;
}

async function client(port: number, pongDelayMs = 0): Promise<TestClient> {
  const c = await TestClient.connect(port, pongDelayMs);
  clients.push(c);
  return c;
}

async function joinTwo(port: number): Promise<[TestClient, TestClient, JoinedPayload, JoinedPayload]> {
  const a = await client(port);
  const b = await client(port, 20);
  a.send("join", { roomCode: ROOM });
  const ja = (await a.waitFor("joined")).payload as JoinedPayload;
  b.send("join", { roomCode: ROOM });
  const jb = (await b.waitFor("joined")).payload as JoinedPayload;
  return [a, b, ja, jb];
}

afterEach(() => {
  for (const c of clients.splice(0)) c.ws.terminate();
  server?.close();
  server = null;
});

describe("server join / rejoin", () => {
  it("sends each player a distinct token and colour on join", async () => {
    const port = await start();
    const [, , ja, jb] = await joinTwo(port);
    assert.notEqual(ja.token, jb.token);
    assert.notEqual(ja.playerId, jb.playerId);
    assert.notEqual(ja.token, ja.playerId);
    assert.equal(ja.roomCode, ROOM);
    assert.deepEqual([ja.color, jb.color], ["w", "b"]);
  });

  it("lets a dropped player rejoin within grace and keep the match going", async () => {
    const port = await start();
    const [a, b, ja] = await joinTwo(port);
    await a.waitFor("state");
    a.ws.terminate();
    const match = server!.sessions.rooms.get(ROOM)!.match!;
    for (let i = 0; i < 100 && !(ja.playerId in match.getState().disconnected); i++) await sleep(10);
    assert.ok(ja.playerId in match.getState().disconnected);

    const a2 = await client(port);
    a2.send("join", { roomCode: ROOM, token: ja.token });
    const rejoined = (await a2.waitFor("joined")).payload as JoinedPayload;
    assert.equal(rejoined.playerId, ja.playerId);
    assert.equal(rejoined.color, "w");
    await a2.waitFor("phaseChange");
    await a2.waitFor("state");
    assert.ok(!(ja.playerId in match.getState().disconnected));
    await sleep(100);
    assert.ok(!a2.received.some((m) => m.type === "matchEnd"));
    assert.ok(!b.received.some((m) => m.type === "matchEnd"));
  });

  it("rejects a rejoin with a wrong token", async () => {
    const port = await start();
    const [a] = await joinTwo(port);
    a.ws.terminate();
    const c = await client(port);
    c.send("join", { roomCode: ROOM, token: "not-the-token" });
    const err = await c.waitFor("rejoinFailed");
    assert.ok((err.payload as { message: string }).message.length > 0);
    assert.ok(!c.received.some((m) => m.type === "joined"));
  });

  it("does not let a token hijack a connected player", async () => {
    const port = await start();
    const [a, , ja] = await joinTwo(port);
    const evil = await client(port);
    evil.send("join", { roomCode: ROOM, token: ja.token });
    await evil.waitFor("rejoinFailed");
    assert.ok(!evil.received.some((m) => m.type === "joined"));
    await a.waitFor("state", a.received.length); // original player is still served
  });
});

describe("heartbeat and room lifetime", () => {
  async function rejoin(port: number, token: string): Promise<TestClient> {
    const c = await client(port);
    c.send("join", { roomCode: ROOM, token });
    await c.waitFor("joined");
    return c;
  }

  it("terminates a socket that stops answering pings so its player can rejoin", async () => {
    const port = await start();
    const a = await client(port, -1);
    a.send("join", { roomCode: ROOM });
    const ja = (await a.waitFor("joined")).payload as JoinedPayload;
    const b = await client(port);
    b.send("join", { roomCode: ROOM });
    await b.waitFor("joined");
    await once(a.ws, "close");

    const a2 = await rejoin(port, ja.token);
    await a2.waitFor("state");
    assert.ok(b.ws.readyState === WebSocket.OPEN); // the responsive player was not dropped
  });

  it("keeps the room when both players drop and lets both rejoin within grace", async () => {
    const port = await start();
    const [a, b, ja, jb] = await joinTwo(port);
    a.ws.terminate();
    b.ws.terminate();
    const match = server!.sessions.rooms.get(ROOM)!.match!;
    for (let i = 0; i < 100 && Object.keys(match.getState().disconnected).length < 2; i++) await sleep(10);
    assert.equal(Object.keys(match.getState().disconnected).length, 2);
    assert.ok(server!.sessions.rooms.has(ROOM));

    const a2 = await rejoin(port, ja.token);
    const b2 = await rejoin(port, jb.token);
    await a2.waitFor("state");
    await b2.waitFor("state");
    await sleep(100);
    assert.ok(!a2.received.some((m) => m.type === "matchEnd"));
    assert.ok(!b2.received.some((m) => m.type === "matchEnd"));
    assert.deepEqual(match.getState().disconnected, {});
  });

  it("removes a waiting room when its only player leaves", async () => {
    const port = await start();
    const a = await client(port);
    a.send("join", { roomCode: ROOM });
    const ja = (await a.waitFor("joined")).payload as JoinedPayload;
    const firstRoom = server!.sessions.rooms.get(ROOM);
    a.ws.terminate();
    for (let i = 0; i < 100 && server!.sessions.rooms.has(ROOM); i++) await sleep(10);
    assert.ok(!server!.sessions.rooms.has(ROOM));

    const b = await client(port);
    b.send("join", { roomCode: ROOM });
    const jb = (await b.waitFor("joined")).payload as JoinedPayload;
    assert.notEqual(jb.playerId, ja.playerId);
    assert.notEqual(server!.sessions.rooms.get(ROOM), firstRoom);
  });
});

describe("latency measurement", () => {
  it("measures a non-zero RTT from ping/pong", async () => {
    const port = await start();
    await joinTwo(port);
    const [white, black] = server!.sessions.rooms.get(ROOM)!.players;
    for (let i = 0; i < 100 && !(black!.rttMs > 0 && white!.rttMs > 0); i++) await sleep(10);
    assert.ok(white!.rttMs > 0);
    assert.ok(black!.rttMs >= 15, `20ms pong delay should show in RTT, got ${black!.rttMs}`);
  });

  it("ignores spoofed and unsolicited pongs", async () => {
    const port = await start();
    const a = await client(port, 60_000); // never answers pings itself
    a.send("join", { roomCode: ROOM });
    await a.waitFor("joined");
    const [white] = server!.sessions.rooms.get(ROOM)!.players;
    for (let i = 0; i < 5; i++) a.send("pong", { t: -1e9 });
    await sleep(100);
    assert.ok(white!.rttMs < 1000, `spoofed pong leaked into RTT: ${white!.rttMs}`);
  });

  it("converts RTT to a one-way latency clamped to the max rewind", () => {
    assert.equal(oneWayLatencyMs(0), 0);
    assert.equal(oneWayLatencyMs(80), 40);
    assert.equal(oneWayLatencyMs(5000), MAX_REWIND_MS);
  });
});
