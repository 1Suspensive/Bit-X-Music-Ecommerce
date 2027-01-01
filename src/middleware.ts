import { defineMiddleware, sequence } from "astro:middleware";

const safeMethods = new Set(["GET", "HEAD", "OPTIONS"]);
const gumroadWebhookPath =
  /^\/api\/webhooks\/payments\/[A-Za-z0-9_-]{43}\/(?:sale|refund|dispute|dispute_won)\/?$/;

const adminPrivacy = defineMiddleware(async ({ url }, next) => {
  const response = await next();
  // A cached login redirect can send an authenticated admin back to the login page.
  if (/^\/(?:api\/)?admin(?:\/|$)/.test(url.pathname)) {
    response.headers.set("Cache-Control", "private, no-store");
    response.headers.append("Vary", "Cookie");
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
    response.headers.set("Referrer-Policy", "same-origin");
  }
  if (url.pathname.startsWith("/api/")) {
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
    response.headers.set("Cache-Control", "private, no-store");
    response.headers.set("Referrer-Policy", "no-referrer");
  }
  return response;
});

const handleRequest = defineMiddleware(({ request, url, isPrerendered, rewrite }, next) => {
  if (isPrerendered || safeMethods.has(request.method)) return next();
  const origin = request.headers.get("origin");
  if (origin === url.origin && request.headers.get("sec-fetch-site") !== "cross-site") return next();

  // Gumroad sends form data without Origin. The route authenticates the secret path.
  if (request.method === "POST" && origin === null && gumroadWebhookPath.test(url.pathname))
    return next();

  // Render a fresh GET for browser navigations without replaying the rejected POST.
  if (request.headers.get("accept")?.includes("text/html") &&
      (!url.pathname.startsWith("/api/") || url.pathname === "/api/checkout"))
    return rewrite(new Request(new URL("/403", url)));
  return new Response(null, { status: 403 });
});

export const onRequest = sequence(adminPrivacy, handleRequest);
