import process from "node:process";
import { URL } from "node:url";
import { defineConfig } from "astro/config";
import node from "@astrojs/node";
import tailwindcss from "@tailwindcss/vite";
import { loadEnv } from "vite";
import { securityHeaders } from "./src/lib/security-headers.mjs";

const { SITE_URL } = loadEnv(
  process.env.NODE_ENV ?? "development",
  process.cwd(),
  "",
);

const site = SITE_URL ?? "http://localhost:4321";
const siteUrl = new URL(site);

// Let the Node adapter trust our own host/port so request.url keeps them and
// the CSRF origin check succeeds. Without this Astro drops the port and every
// POST below a non-default port is rejected as cross-site.
const allowedDomain = {
  hostname: siteUrl.hostname,
  protocol: siteUrl.protocol.replace(":", ""),
  ...(siteUrl.port ? { port: siteUrl.port } : {}),
};

export default defineConfig({
  site,
  output: "server",
  adapter: node({
    mode: "standalone",
  }),
  security: {
    allowedDomains: [allowedDomain],
    // The application middleware checks origin with a single exception for Gumroad.
    checkOrigin: false,
  },
  server: ({ command }) => ({ headers: securityHeaders(command === "dev") }),
  // The dev toolbar injects an inline script with page-specific metadata.
  devToolbar: { enabled: false },
  build: { inlineStylesheets: "never" },
  vite: {
    build: { assetsInlineLimit: 0 },
    plugins: [tailwindcss()],
  },
});
