import { createServer } from "node:http";
import process from "node:process";
import { securityHeaders } from "./src/lib/security-headers.mjs";

// Use the built adapter handler for both prerendered pages and SSR routes.
process.env.ASTRO_NODE_AUTOSTART = "disabled";
const { handler } = await import("./dist/server/entry.mjs");
const headers = Object.entries(securityHeaders());
const host = process.env.HOST ?? "localhost";
const port = Number(process.env.PORT ?? 4321);

createServer((request, response) => {
  for (const [name, value] of headers) {
    response.setHeader(name, value);
  }

  handler(request, response);
}).listen(port, host, () => {
  process.stdout.write(`BITX MUSIC: http://${host}:${port}\n`);
});
