import { defineMiddleware } from "astro:middleware";

const safeMethods = new Set(["GET", "HEAD", "OPTIONS"]);
const gumroadWebhookPath =
  /^\/api\/webhooks\/payments\/[A-Za-z0-9_-]{43}\/(?:sale|refund|dispute|dispute_won)\/?$/;

export const onRequest = defineMiddleware(({ request, url, isPrerendered, rewrite }, next) => {
  if (isPrerendered || safeMethods.has(request.method)) return next();
  const origin = request.headers.get("origin");
  if (origin === url.origin) return next();

  // Gumroad sends form data without Origin. The route authenticates the secret path.
  if (request.method === "POST" && origin === null && gumroadWebhookPath.test(url.pathname))
    return next();

  // Render a fresh GET for browser navigations without replaying the rejected POST.
  if (request.headers.get("accept")?.includes("text/html") &&
      (!url.pathname.startsWith("/api/") || url.pathname === "/api/checkout"))
    return rewrite(new Request(new URL("/403", url)));
  return new Response(null, { status: 403 });
});
