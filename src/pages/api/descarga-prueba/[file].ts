import type { APIRoute } from "astro";
import { readFile } from "node:fs/promises";
import { buyerEmail, privateHeaders } from "../../../lib/payments/access";
import { testDelivery } from "../../../lib/payments/test-delivery";
import { resolvePrivateMedia } from "../../../lib/storage";

export const prerender = false;

export const GET: APIRoute = async ({ cookies, params }) => {
  const unavailable = () =>
    new Response(null, { status: 404, headers: { ...privateHeaders, "X-Astro-Reroute": "no" } });
  const file = params.file;
  if (file !== "paquete.zip" && file !== "licencia.pdf") return unavailable();
  const email = await buyerEmail(cookies);
  const trial = email && (await testDelivery(email));
  if (!trial) return unavailable();
  const zip = file === "paquete.zip";
  const bytes = await readFile(
    resolvePrivateMedia(zip ? trial.zip : trial.pdf),
  ).catch(() => null);
  if (!bytes) return unavailable();
  return new Response(new Uint8Array(bytes), {
    headers: {
      ...privateHeaders,
      "Content-Type": zip ? "application/zip" : "application/pdf",
      "Content-Disposition": `attachment; filename="${file}"`,
    },
  });
};
