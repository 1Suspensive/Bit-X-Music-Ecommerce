import type { APIRoute } from "astro";
import { getCatalogBeats, getGenres } from "../lib/db/queries";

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
    paths.add(`/beats/${beat.genreSlug}/${beat.slug}`);
  }

  const entries = [...paths].flatMap(path => [path, "/en" + path]).map((pathname) => {
    const loc = new URL(pathname, origin).href;
    return `  <url><loc>${loc}</loc></url>`;
  });

  const body = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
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
