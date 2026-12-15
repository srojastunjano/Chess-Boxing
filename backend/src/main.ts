import { createServer, parseAllowedOrigins } from "./server.js";

const port = Number(process.env.PORT ?? 8080);
createServer(port, undefined, parseAllowedOrigins(process.env.ALLOWED_ORIGINS));
console.log(`WebSocket server listening on ${port}`);
