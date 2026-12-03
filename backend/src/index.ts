import express from "express";
import { createServer } from "node:http";
import { WebSocketServer } from "ws";
import type { Message } from "../../types/index.js";

const app = express();
const server = createServer(app);
const wss = new WebSocketServer({ server });

wss.on("connection", (socket) => {
  socket.on("message", (data) => {
    const msg: Message = { type: "echo", payload: data.toString() };
    socket.send(JSON.stringify(msg));
  });
});

const port = Number(process.env.PORT ?? 3001);
server.listen(port, () => console.log(`listening on ${port}`));
