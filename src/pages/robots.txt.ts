import type { APIRoute } from "astro";

export const prerender = true;

const BODY = `User-agent: *
Allow: /
Disallow: /admin
Disallow: /admin/
Disallow: /api/
Disallow: /pedido/
Disallow: /en/pedido/
Disallow: /recuperar-pedido
Disallow: /en/recuperar-pedido

Sitemap: {SITE_URL}/sitemap.xml
`;

export const GET: APIRoute = ({ site }) => {
  const origin = (site ?? new URL("http://localhost:4321")).href;
  const base = origin.replace(/\/$/, "");
  return new Response(BODY.replace("{SITE_URL}", base), {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=86400",
    },
  });
};
