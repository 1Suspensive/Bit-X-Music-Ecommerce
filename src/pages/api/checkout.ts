import type { APIRoute } from "astro";
import { and, eq } from "drizzle-orm";
import { db } from "../../lib/db/client";
import { beats } from "../../lib/db/schema";
import { privateHeaders, sameOrigin, withinLimit } from "../../lib/payments/access";
import { paymentTestSlug, paymentTestProduct, paymentTestPackage, PRICE_CENTS, purchaseEnabled } from "../../lib/payments/config";
import { deliveryReady } from "../../lib/payments/checkout-status";
import { licenseTerms } from "../../lib/payments/orders";
import { resolvePrivateMedia } from "../../lib/storage";
import { stat } from "node:fs/promises";
import { gumroad, validateProduct } from "../../lib/payments/gumroad";

export const prerender = false;

// Only report the public sale state. This endpoint never grants access to a purchase.
export const GET: APIRoute = async ({ url }) => {
  const ready = await deliveryReady(url.searchParams.get("beat") ?? "", Number(url.searchParams.get("since")));
  return Response.json({ ready }, { headers: privateHeaders });
};

export const POST: APIRoute = async ({ request, url, clientAddress }) => {
  if (!purchaseEnabled())
    return new Response("Checkout temporalmente no disponible.", {
      status: 503,
    });
  if (!sameOrigin(request, url)) return new Response(null, { status: 403 });
  if (!(await withinLimit("checkout", clientAddress, 20, 300))) {
    return new Response("Intenta de nuevo en unos minutos.", { status: 429 });
  }
  const slug = (await request.formData()).get("beat");
  if (typeof slug !== "string" || !/^[a-z0-9-]{1,128}$/.test(slug))
    return new Response(null, { status: 400 });
  if (!purchaseEnabled(slug)) return new Response(null, { status: 404 });
  const [beat] = await db
    .select()
    .from(beats)
    .where(and(eq(beats.slug, slug), eq(beats.status, "available")))
    .limit(1);
  if (
    !beat?.gumroadProductId ||
    !beat.gumroadCheckoutUrl ||
    (beat.gumroadSync && beat.gumroadSync.state !== "synced") ||
    beat.soldOrderId ||
    !beat.privatePackagePath ||
    beat.priceUsdCents !== PRICE_CENTS
  )
    return new Response("Este beat no está disponible para compra.", {
      status: 409,
    });
  try {
    const permitted = slug === paymentTestSlug
      ? beat.gumroadProductId === paymentTestProduct && beat.privatePackagePath === paymentTestPackage
      : beat.gumroadProductId !== paymentTestProduct && Boolean(await licenseTerms());
    if (!permitted || !(await stat(resolvePrivateMedia(beat.privatePackagePath))).isFile())
      throw new Error("Entrega no disponible.");
    await validateProduct(beat.gumroadProductId, beat.gumroadCheckoutUrl, true);
    return new Response(null, {
      status: 303,
      headers: {
        Location: gumroad.checkoutUrl(beat.gumroadCheckoutUrl),
        "Cache-Control": "no-store",
      },
    });
  } catch {
    return new Response("El checkout no está disponible para este beat.", {
      status: 503,
    });
  }
};
