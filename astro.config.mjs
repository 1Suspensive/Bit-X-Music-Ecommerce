import process from "node:process";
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

export default defineConfig({
  site: SITE_URL ?? "http://localhost:4321",
  output: "server",
  adapter: node({
    mode: "standalone",
  }),
  server: ({ command }) => ({ headers: securityHeaders(command === "dev") }),
  // The dev toolbar injects an inline script with page-specific metadata.
  devToolbar: { enabled: false },
  build: { inlineStylesheets: "never" },
  vite: {
    build: { assetsInlineLimit: 0 },
    plugins: [tailwindcss()],
  },
});
