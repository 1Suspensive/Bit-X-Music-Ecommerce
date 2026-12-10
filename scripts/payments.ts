import "dotenv/config";
import { and, desc, eq, isNull } from "drizzle-orm";
import { stat } from "node:fs/promises";
import { db, pool } from "../src/lib/db/client";
import { beats, orders } from "../src/lib/db/schema";
import { readEnv } from "../src/lib/env";
import { resolvePrivateMedia } from "../src/lib/storage";
import { requestRecovery } from "../src/lib/payments/access";
import {
  PRICE_CENTS,
  paymentTestSlug,
  providerName,
  requiredEnv,
  SITE_ORIGIN,
  tokenPattern,
} from "../src/lib/payments/config";
import {
  gumroadAccount,
  subscribe,
  validateProduct,
} from "../src/lib/payments/gumroad";
import { licenseTerms } from "../src/lib/payments/orders";
import { runPaymentWorker } from "../src/lib/payments/worker";
import { migrateExistingPayments } from "./migrate-live-payments";
import { seedPaymentTest } from "./seed-payment-test";

async function main([command, arg, id, url]: (string | undefined)[]) {
  if (command === "prepare-official-test") {
    if (
      SITE_ORIGIN() !== "https://bitxmusic.com" ||
      readEnv("PAYMENTS_TEST_ONLY") !== "true"
    ) {
      throw new Error(
        "Configura PAYMENTS_TEST_ONLY=true para el ensayo en el dominio oficial.",
      );
    }
    await migrateExistingPayments();
    await seedPaymentTest(true);
    await main([
      "bind",
      paymentTestSlug,
      "JMG6udoCOXmWXx8ZjYhrTw==",
      "https://bitxmusic.gumroad.com/l/fimiyn",
    ]);
    await main(["subscribe"]);
    return;
  }
  if (command === "work") return runPaymentWorker();
  if (command === "account") {
    console.log("GUMROAD_SELLER_ID=" + (await gumroadAccount()).user_id);
    return;
  }
  if (command === "validate" && arg && id) {
    const validated = await validateProduct(arg, id, false);
    console.log({
      productId: validated.id,
      published: validated.published,
      maxPurchaseCount: validated.max_purchase_count,
    });
    return;
  }
  if (command === "bind" && arg && id && url) {
    if ((await gumroadAccount()).user_id !== requiredEnv("GUMROAD_SELLER_ID")) {
      throw new Error("El token corresponde a otro vendedor.");
    }
    await validateProduct(id, url, false);
    if (!(await licenseTerms()))
      throw new Error("Configura LICENSE_TERMS_PATH antes de asociar.");
    await db.transaction(async (tx) => {
      const [beat] = await tx
        .select()
        .from(beats)
        .where(eq(beats.slug, arg))
        .for("update");
      if (
        !beat?.privatePackagePath ||
        beat.priceUsdCents !== PRICE_CENTS ||
        beat.soldOrderId ||
        (beat.gumroadProductId && beat.gumroadProductId !== id) ||
        beat.status === "sold" ||
        !beat.samplesCleared
      ) {
        throw new Error(
          "El beat debe tener su ZIP, precio de USD 60 y estado compatible.",
        );
      }
      if (!(await stat(resolvePrivateMedia(beat.privatePackagePath))).isFile())
        throw new Error("El ZIP no existe.");
      await tx
        .update(beats)
        .set({ gumroadProductId: id, gumroadCheckoutUrl: url })
        .where(eq(beats.id, beat.id));
    });
    console.log("Asociación verificada.");
    return;
  }
  if (command === "subscribe") {
    const key = requiredEnv("GUMROAD_WEBHOOK_PATH_SECRET");
    if (!tokenPattern.test(key))
      throw new Error("Genera una clave aleatoria de 32 bytes en base64url.");
    if ((await gumroadAccount()).user_id !== requiredEnv("GUMROAD_SELLER_ID")) {
      throw new Error("El token corresponde a otro vendedor.");
    }
    await subscribe(new URL("/api/webhooks/payments/" + key, SITE_ORIGIN()));
    console.log("Notificaciones de Gumroad verificadas.");
    return;
  }
  if (command === "orders") {
    const rows = await db
      .select({
        id: orders.id,
        beatId: orders.beatId,
        status: orders.status,
        reason: orders.reviewReason,
        payment: orders.providerReference,
        createdAt: orders.createdAt,
      })
      .from(orders)
      .where(eq(orders.provider, providerName))
      .orderBy(desc(orders.id))
      .limit(100);
    console.table(rows);
    return;
  }
  if (command === "resend" && arg && /^\d+$/.test(arg)) {
    const [order] = await db
      .select({ email: orders.buyerEmail })
      .from(orders)
      .innerJoin(beats, eq(beats.soldOrderId, orders.id))
      .where(
        and(
          eq(orders.id, Number(arg)),
          eq(orders.status, "paid"),
          eq(orders.provider, providerName),
        ),
      );
    if (!order) throw new Error("No existe un pedido vigente con ese ID.");
    await requestRecovery(order.email);
    console.log("Se envió un enlace nuevo al correo verificado del pedido.");
    return;
  }
  if (command === "archive" && arg) {
    const [beat] = await db.select().from(beats).where(eq(beats.slug, arg));
    if (!beat?.gumroadProductId)
      throw new Error("No existe una asociación con Gumroad.");
    const { gumroad } = await import("../src/lib/payments/gumroad");
    await gumroad.disableProduct(beat.gumroadProductId);
    await db
      .update(beats)
      .set({ status: "archived" })
      .where(and(eq(beats.id, beat.id), isNull(beats.soldOrderId)));
    console.log("La oferta de Gumroad está retirada.");
    return;
  }
  if (command === "config") {
    console.log({
      site: SITE_ORIGIN(),
      enabled: readEnv("PAYMENTS_ENABLED") === "true",
    });
    return;
  }
  throw new Error(
    "Comandos: account, validate ID URL, bind SLUG ID URL, subscribe, work, orders, resend ID, archive SLUG.",
  );
}

try {
  await main(process.argv.slice(2));
} catch (error) {
  console.error(
    error instanceof Error && error.name === "Error"
      ? error.message
      : "Falló la operación de pagos.",
  );
  process.exitCode = 1;
} finally {
  await pool.end();
}
