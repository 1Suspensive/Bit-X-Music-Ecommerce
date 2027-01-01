import { mkdir, rename } from "node:fs/promises";
import { URL } from "node:url";

// Hostinger serves files in dist/client before the Node handler can set headers.
const client = new URL("../dist/client/", import.meta.url);
const assets = new URL("../dist/server/static/", import.meta.url);
await mkdir(assets, { recursive: true });
for (const name of ["brand", "covers", "og", "previews", "favicon.png"]) {
  await rename(new URL(name, client), new URL(name, assets));
}
