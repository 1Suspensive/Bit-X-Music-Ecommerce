import type { APIRoute } from "astro";
import { getCatalogBeats, getGenres } from "../lib/db/queries";
import { paymentTestSlug } from "../lib/payments/config";

export const prerender = false;

export const GET: APIRoute = async ({ site, url }) => {
  const origin = site ?? new URL(url.origin);
  const genres = await getGenres();
  const beats = await getCatalogBeats();

  const paths = new Set<string>([
    "/",
    "/beats",
    "/como-funciona",
    "/licencia",
    "/preguntas-frecuentes",
    "/contacto",
    "/legal/terminos",
    "/legal/privacidad",
    "/legal/reembolsos",
  ]);

  for (const genre of genres) {
    paths.add(`/beats/${genre.slug}`);
  }

  for (const beat of beats) {
    if (beat.slug === paymentTestSlug) continue;
    paths.add(`/beats/${beat.genreSlug}/${beat.slug}`);
  }

  const entries = [...paths].flatMap(path => {
    const es = new URL(path, origin).href.replaceAll("&", "&amp;");
    const en = new URL("/en" + path, origin).href.replaceAll("&", "&amp;");
    const links = [
      `<xhtml:link rel="alternate" hreflang="es" href="${es}"/>`,
      `<xhtml:link rel="alternate" hreflang="en" href="${en}"/>`,
      `<xhtml:link rel="alternate" hreflang="x-default" href="${es}"/>`,
    ].join("");
    return [es, en].map(loc => `  <url><loc>${loc}</loc>${links}</url>`);
  });

  const body = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
    ...entries,
    "</urlset>",
  ].join("\n");

  return new Response(body, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=600",
    },
  });
};
