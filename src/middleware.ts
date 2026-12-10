import { defineMiddleware } from "astro:middleware";

const safeMethods = new Set(["GET", "HEAD", "OPTIONS"]);
const gumroadWebhookPath =
  /^\/api\/webhooks\/payments\/[A-Za-z0-9_-]{43}\/(?:sale|refund|dispute|dispute_won)\/?$/;

export const onRequest = defineMiddleware(({ request, url, isPrerendered }, next) => {
  const origin = request.headers.get("origin");
  if (isPrerendered || safeMethods.has(request.method) || origin === url.origin)
    return next();

  // Gumroad sends form data without Origin. The route authenticates the secret path.
  if (request.method === "POST" && origin === null && gumroadWebhookPath.test(url.pathname))
    return next();

  return new Response(null, { status: 403 });
});
