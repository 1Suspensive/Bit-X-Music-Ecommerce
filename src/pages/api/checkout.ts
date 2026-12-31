import type { APIRoute } from "astro";
import { and, eq } from "drizzle-orm";
import { db } from "../../lib/db/client";
import { beats, checkoutAcceptances } from "../../lib/db/schema";
import { buyerNameInput, emailInput, privateHeaders, sameOrigin, withinLimit } from "../../lib/payments/access";
import { paymentTestSlug, paymentTestProduct, paymentTestPackage, PRICE_CENTS, purchaseEnabled, queueTimestamp } from "../../lib/payments/config";
import { deliveryReady } from "../../lib/payments/checkout-status";
import { buyerKey, contractHash, englishContractHash } from "../../lib/payments/contract";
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
  const form = await request.formData();
  const slug = form.get("beat");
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
    !beat.privatePackagePath || !beat.samplesCleared ||
    beat.priceUsdCents !== PRICE_CENTS
  )
    return new Response("Este beat no está disponible para compra.", {
      status: 409,
    });
  try {
    const permitted = slug === paymentTestSlug
      ? beat.gumroadProductId === paymentTestProduct && beat.privatePackagePath === paymentTestPackage
      : beat.gumroadProductId !== paymentTestProduct;
    if (!permitted || !(await stat(resolvePrivateMedia(beat.privatePackagePath))).isFile())
      throw new Error("Entrega no disponible.");
    await validateProduct(beat.gumroadProductId, beat.gumroadCheckoutUrl, true);
    const destination = new URL(gumroad.checkoutUrl(beat.gumroadCheckoutUrl));
    if (slug !== paymentTestSlug) {
      const name = buyerNameInput.safeParse(form.get("name"));
      const email = emailInput.safeParse(form.get("email"));
      const agreement = form.get("agreement");
      if (!name.success || !email.success || (agreement !== contractHash && agreement !== englishContractHash))
        return new Response("Revisa tus datos y acepta el contrato vigente antes de continuar.", {
          status: 400, headers: privateHeaders,
        });
      const acceptance = { buyerName: name.data, contractHash: agreement, acceptedAt: queueTimestamp() };
      await db.insert(checkoutAcceptances)
        .values({ beatId: beat.id, emailHash: buyerKey(email.data), ...acceptance })
        .onDuplicateKeyUpdate({ set: acceptance });
      destination.searchParams.set("email", email.data);
      destination.searchParams.set("full_name", name.data);
    }
    return new Response(null, {
      status: 303,
      headers: {
        Location: destination.href,
        "Referrer-Policy": "no-referrer",
        "Cache-Control": "no-store",
      },
    });
  } catch {
    return new Response("El checkout no está disponible para este beat.", {
      status: 503,
    });
  }
};
