import { createServer } from "node:http";
import process from "node:process";
import { URL, fileURLToPath } from "node:url";
import send from "send";
import { securityHeaders } from "./src/lib/security-headers.mjs";

// Use the built adapter handler for both prerendered pages and SSR routes.
process.env.ASTRO_NODE_AUTOSTART = "disabled";
const { handler } = await import("./dist/server/entry.mjs");
const headers = Object.entries(securityHeaders());
const host = process.env.HOST ?? "localhost";
const port = Number(process.env.PORT ?? 4321);
const site = new URL(process.env.SITE_URL ?? "http://localhost:4321");
const staticRoot = fileURLToPath(new URL("./dist/server/static/", import.meta.url));

const legacyAssets = new Map([
  ["/previews/beat-trap-04.mp3", "/previews/beat-trap-04-preview.mp3"],
  ["/brand/mail.png", "/brand/bitxmusic-logo.png"],
]);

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
  const redirect = legacyAssets.get(path);
  if (["GET", "HEAD"].includes(request.method) && redirect) {
    response.writeHead(301, { Location: redirect });
    response.end();
    return;
  }
  if (["GET", "HEAD"].includes(request.method) &&
      /^\/(?:favicon\.png|(?:brand|covers|og|previews)\/[a-z0-9-]+\.(?:webp|png|mp3))$/.test(path)) {
    const file = send(request, path, { root: staticRoot, maxAge: "7d", dotfiles: "deny" });
    file.on("error", error => {
      response.writeHead(error.statusCode ?? 500, { "Cache-Control": "no-store" });
      response.end();
    });
    file.pipe(response);
    return;
  }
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
