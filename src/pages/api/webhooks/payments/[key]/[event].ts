import type { APIRoute } from "astro";
import { db } from "../../../../../lib/db/client";
import { paymentEvents } from "../../../../../lib/db/schema";
import { readEnv } from "../../../../../lib/env";
import {
  matchesSecret,
  providerName,
  queueTimestamp,
  token,
} from "../../../../../lib/payments/config";
import { events, gumroad } from "../../../../../lib/payments/gumroad";

export const prerender = false;

export const POST: APIRoute = async ({ params, request }) => {
  const secret = readEnv("GUMROAD_WEBHOOK_PATH_SECRET");
  if (
    !secret ||
    !params.key ||
    !matchesSecret(params.key, secret) ||
    !events.some((event) => event === params.event)
  ) {
    return new Response(null, { status: 404, headers: { "X-Astro-Reroute": "no" } });
  }
  const notice = await gumroad.readNotice(request).catch(() => undefined);
  if (!notice) return new Response(null, { status: 400 });
  const now = queueTimestamp();
  try {
    await db.insert(paymentEvents).values({
      provider: providerName,
      eventId: token(),
      payloadJson: {
        saleId: notice.saleId,
        event: params.event,
        test: notice.test,
      },
      receivedAt: now,
      nextAttemptAt: now,
      processedAt: notice.test ? now : null,
    });
  } catch {
    console.error("No se pudo guardar un aviso de Gumroad.");
    return new Response(null, { status: 503 });
  }
  return new Response(null, { status: 204 });
};
