import { createServer } from "node:http";
import process from "node:process";
import { URL } from "node:url";
import { securityHeaders } from "./src/lib/security-headers.mjs";

// Use the built adapter handler for both prerendered pages and SSR routes.
process.env.ASTRO_NODE_AUTOSTART = "disabled";
const { handler } = await import("./dist/server/entry.mjs");
const headers = Object.entries(securityHeaders());
const host = process.env.HOST ?? "localhost";
const port = Number(process.env.PORT ?? 4321);
const site = new URL(process.env.SITE_URL ?? "http://localhost:4321");

createServer((request, response) => {
  const protocol = request.headers["x-forwarded-proto"]?.split(",")[0].trim();
  const production = site.protocol === "https:";
  if (production && protocol === "http") {
    const destination = new URL(request.url ?? "/", site);
    response.writeHead(308, { Location: site.origin + destination.pathname + destination.search });
    response.end();
    return;
  }
  for (const [name, value] of headers) {
    if (name === "Strict-Transport-Security" && !production) continue;
    response.setHeader(name, value);
  }

  const path = request.url?.split("?")[0] ?? "/";
  const upload = /^\/api\/admin\/beats(?:\/\d+)?\/?$/.test(path);
  const limit = upload ? 1024 ** 3 + 40 * 1024 ** 2 : 64 * 1024;
  if (!["GET", "HEAD"].includes(request.method ?? "") &&
      Number(request.headers["content-length"]) > limit) {
    response.writeHead(413, { "Cache-Control": "no-store" });
    response.end();
    return;
  }
  handler(request, response);
}).listen(port, host, () => {
  process.stdout.write(`BITX MUSIC: http://${host}:${port}\n`);
});
