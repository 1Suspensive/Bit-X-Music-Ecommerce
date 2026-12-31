import "dotenv/config";
import { and, desc, eq, gte, isNull } from "drizzle-orm";
import { setTimeout } from "node:timers/promises";
import { stat, writeFile } from "node:fs/promises";
import { db, pool } from "../src/lib/db/client";
import { beats, orders, paymentEvents } from "../src/lib/db/schema";
import { readEnv } from "../src/lib/env";
import { resolvePrivateMedia } from "../src/lib/storage";
import { emailInput, requestRecovery } from "../src/lib/payments/access";
import {
  PRICE_CENTS,
  paymentTestSlug,
  paymentTestProduct,
  providerName,
  requiredEnv,
  SITE_ORIGIN,
  token,
  tokenPattern,
} from "../src/lib/payments/config";
import {
  gumroadAccount,
  events,
  subscribe,
  validateProduct,
} from "../src/lib/payments/gumroad";
import { licenseTerms } from "../src/lib/payments/orders";
import { runPaymentWorker } from "../src/lib/payments/worker";
import { sendPurchaseMail } from "../src/lib/payments/mail";
import { brandedEmail } from "../src/lib/payments/access-email";
import { migrateExistingPayments, migrateGumroadSync } from "./migrate-live-payments";
import { seedPaymentTest } from "./seed-payment-test";
import type { RowDataPacket } from "mysql2";

async function main([command, arg, id, url]: (string | undefined)[]) {
  if (command === "hostinger-work") {
    if (readEnv("PAYMENTS_ENABLED") === "true" && readEnv("PAYMENTS_TEST_ONLY") !== "true") {
      await migrateGumroadSync();
      return runPaymentWorker();
    }
    if (
      readEnv("PAYMENTS_TEST_ONLY") !== "true" ||
      readEnv("PAYMENTS_ENABLED") !== "true"
    )
      return;
    if (SITE_ORIGIN() !== "https://bitxmusic.com")
      throw new Error("Dominio incorrecto para el ensayo.");
    if (!tokenPattern.test(readEnv("GUMROAD_WEBHOOK_PATH_SECRET") ?? "")) {
      throw new Error("GUMROAD_WEBHOOK_PATH_SECRET debe contener 43 caracteres base64url.");
    }
    const connection = await pool.getConnection();
    try {
      // Keep the advisory lock alive while Gumroad delivers the test events.
      await connection.query("SET SESSION wait_timeout = 300");
      const [locks] = await connection.query<
        (RowDataPacket & { acquired: number })[]
      >("SELECT GET_LOCK('bitx-hostinger-test-bootstrap', 0) AS acquired");
      if (locks[0]?.acquired !== 1) return;
      try {
        const marker = resolvePrivateMedia("payment-test/.hostinger-ready");
        const ready = await stat(marker).then(
          (file) => file.isFile(),
          () => false,
        );
        if (!ready) {
          await main(["prepare-official-test"]);
          await main(["verify-webhooks"]);
          await writeFile(marker, "fimiyn\n", { mode: 0o600 });
        }
      } finally {
        await connection.query(
          "DO RELEASE_LOCK('bitx-hostinger-test-bootstrap')",
        );
      }
    } finally {
      connection.release();
    }
    await migrateGumroadSync();
    await runPaymentWorker();
    return;
  }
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
      paymentTestProduct,
      "https://bitxmusic.gumroad.com/l/fimiyn",
    ]);
    await main(["subscribe"]);
    return;
  }
  if (command === "sync-schema") return migrateGumroadSync();
  if (command === "work") {
    await migrateGumroadSync();
    return runPaymentWorker();
  }
  if (command === "verify-mail" && arg) {
    const subject = "Prueba de correo de BITXMUSIC";
    const message = "Este mensaje comprueba el remitente de BITXMUSIC. No corresponde a una compra.";
    await sendPurchaseMail(
      emailInput.parse(arg),
      subject,
      message,
      "bitx-mail-test-" + token(),
      brandedEmail(new URL(SITE_ORIGIN()), subject, message,
        `<p style="margin:16px 0 20px;line-height:1.6;color:#414545">${message}</p>`),
    );
    console.log("El proveedor aceptó el correo de prueba.");
    return;
  }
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
    if (!(arg === paymentTestSlug && id === paymentTestProduct && readEnv("PAYMENTS_TEST_ONLY") === "true") &&
        !(await licenseTerms()))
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
  if (command === "subscribe" || command === "verify-webhooks") {
    const key = requiredEnv("GUMROAD_WEBHOOK_PATH_SECRET");
    if (!tokenPattern.test(key))
      throw new Error("Genera una clave aleatoria de 32 bytes en base64url.");
    if ((await gumroadAccount()).user_id !== requiredEnv("GUMROAD_SELLER_ID")) {
      throw new Error("El token corresponde a otro vendedor.");
    }
    const started = new Date(Math.floor(Date.now() / 1000) * 1000);
    const endpoint = new URL("/api/webhooks/payments/" + key, SITE_ORIGIN());
    await subscribe(endpoint, command === "verify-webhooks");
    if (command === "subscribe") {
      console.log("Suscripciones de Gumroad registradas.");
      return;
    }
    const received = new Set<string>();
    for (let attempt = 0; attempt < 20; attempt += 1) {
      const rows = await db
        .select({ payload: paymentEvents.payloadJson })
        .from(paymentEvents)
        .where(
          and(
            eq(paymentEvents.provider, providerName),
            gte(paymentEvents.receivedAt, started),
          ),
        );
      for (const { payload } of rows) {
        const event = payload as { test?: boolean; event?: string } | null;
        if (event?.test && event.event) received.add(event.event);
      }
      if (events.every((event) => received.has(event))) break;
      await setTimeout(1500);
    }
    if (!events.every((event) => received.has(event))) {
      throw new Error(
        "Avisos de prueba pendientes: " +
          events.filter((event) => !received.has(event)).join(", "),
      );
    }
    console.log("Avisos de prueba recibidos por HTTPS: " + events.join(", "));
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
    "Comandos: prepare-official-test, hostinger-work, sync-schema, account, validate ID URL, bind SLUG ID URL, subscribe, verify-webhooks, verify-mail EMAIL, work, orders, resend ID, archive SLUG.",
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
