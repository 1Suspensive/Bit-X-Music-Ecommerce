import { createHmac } from "node:crypto";
import { and, asc, desc, eq, gte, gt, lte, or, sql } from "drizzle-orm";
import { stat } from "node:fs/promises";
import { ZodError } from "zod";
import { db } from "../db/client";
import { beats, orders, paymentEvents } from "../db/schema";
import { readEnv } from "../env";
import { resolvePrivateMedia } from "../storage";
import {
  paymentTestPackage,
  paymentTestProduct,
  paymentTestSlug,
  PRICE_CENTS,
  providerName,
  requiredEnv,
} from "./config";
import { GumroadError, gumroadAccount, saleDetails } from "./gumroad";
import { saveLicense } from "./license";
import { sendAccessLink } from "./mail";
import { disposition } from "./orders";

const day = 86_400_000;
const testMode = () => readEnv("PAYMENTS_TEST_ONLY") === "true";
const emailKey = (email: string) =>
  createHmac("sha256", requiredEnv("SESSION_SECRET"))
    .update("bitx:test:" + email)
    .digest("hex");

type Notice = { saleId: string; event: string; test: boolean };

function deliveryFailure(error: unknown, stage: string) {
  if (error instanceof GumroadError) return `Gumroad HTTP ${error.status}`;
  if (error instanceof ZodError)
    return `Respuesta de Gumroad: ${error.issues.map((issue) => issue.path[0]).join(", ")}`;
  if (
    error instanceof Error &&
    /^(Resend devolvió HTTP \d+\.|Falta la variable (MAIL_FROM|SMTP_HOST|SMTP_USER|SMTP_PASS|RESEND_API_KEY)\.|MAIL_PROVIDER debe ser resend o smtp\.)$/.test(
      error.message,
    )
  )
    return error.message;
  if (stage !== "Envío del correo") return stage;
  const failure = error as {
    code?: string;
    responseCode?: number;
    cause?: { code?: string };
  };
  const code = failure.code ?? failure.cause?.code;
  if (code && /^[A-Z0-9_]{2,35}$/.test(code)) {
    const status = Number.isInteger(failure.responseCode)
      ? ` ${failure.responseCode}`
      : "";
    return `Correo: ${code}${status}`;
  }
  return `Correo pendiente (${readEnv("MAIL_PROVIDER") === "smtp" ? "SMTP" : "Resend"})`;
}
const testSales = and(
  eq(paymentEvents.provider, providerName),
  sql`JSON_UNQUOTE(JSON_EXTRACT(${paymentEvents.payloadJson}, '$.event')) = 'sale'`,
  sql`JSON_UNQUOTE(JSON_EXTRACT(${paymentEvents.payloadJson}, '$.test')) = 'true'`,
);

export async function testStatus() {
  if (!testMode()) return;
  const [beat] = await db
    .select({ id: beats.id, soldOrderId: beats.soldOrderId })
    .from(beats)
    .where(
      and(
        eq(beats.slug, paymentTestSlug),
        eq(beats.gumroadProductId, paymentTestProduct),
      ),
    );
  if (!beat) return;
  const [event] = await db
    .select({
      receivedAt: paymentEvents.receivedAt,
      attempts: paymentEvents.attempts,
      error: sql<
        string | null
      >`JSON_UNQUOTE(JSON_EXTRACT(${paymentEvents.payloadJson}, '$.error'))`,
      delivery: sql<
        string | null
      >`JSON_UNQUOTE(JSON_EXTRACT(${paymentEvents.payloadJson}, '$.delivery'))`,
    })
    .from(paymentEvents)
    .where(
      and(
        testSales,
        sql`JSON_UNQUOTE(JSON_EXTRACT(${paymentEvents.payloadJson}, '$.saleId')) <> 'sample-sale-id'`,
        sql`COALESCE(JSON_UNQUOTE(JSON_EXTRACT(${paymentEvents.payloadJson}, '$.delivery')), 'pending') <> 'duplicate'`,
      ),
    )
    .orderBy(desc(paymentEvents.id))
    .limit(1);
  const purchases = await db
    .select({ status: orders.status })
    .from(orders)
    .where(eq(orders.beatId, beat.id));
  return {
    event,
    orders: purchases.length,
    paid: purchases.some((o) => o.status === "paid"),
  };
}

export async function testDelivery(email: string) {
  if (!testMode()) return;
  const [receipt] = await db
    .select({ eventId: paymentEvents.eventId })
    .from(paymentEvents)
    .where(
      and(
        testSales,
        // Verified receipts can be recovered after the first link expires.
        sql`JSON_UNQUOTE(JSON_EXTRACT(${paymentEvents.payloadJson}, '$.delivery')) IN ('ready', 'sent')`,
        sql`JSON_UNQUOTE(JSON_EXTRACT(${paymentEvents.payloadJson}, '$.buyerKey')) = ${emailKey(email)}`,
      ),
    )
    .orderBy(desc(paymentEvents.id))
    .limit(1);
  if (receipt)
    return {
      zip: paymentTestPackage,
      pdf: `licenses/${receipt.eventId}.pdf`,
    };
}

// A seller's test purchase is separate from a paid order and cannot consume inventory.
export async function processTestDeliveries(sellerId: string) {
  if (!testMode()) return;
  const pending = await db
    .select()
    .from(paymentEvents)
    .where(
      and(
        testSales,
        gte(paymentEvents.receivedAt, new Date(Date.now() - day)),
        or(
          and(
            lte(paymentEvents.nextAttemptAt, new Date()),
            sql`COALESCE(JSON_UNQUOTE(JSON_EXTRACT(${paymentEvents.payloadJson}, '$.delivery')), 'pending') IN ('pending', 'ready')`,
          ),
          // Re-evaluate older notices once after upgrading the verification rules.
          and(
            gt(paymentEvents.attempts, 0),
            sql`JSON_EXTRACT(${paymentEvents.payloadJson}, '$.error') IS NULL`,
            sql`JSON_EXTRACT(${paymentEvents.payloadJson}, '$.delivery') IS NULL`,
          ),
          sql`JSON_UNQUOTE(JSON_EXTRACT(${paymentEvents.payloadJson}, '$.error')) IN ('Respuesta de Gumroad: refunded', 'Identidad de prueba', 'Envío del correo')`,
        ),
      ),
    )
    .orderBy(asc(paymentEvents.id))
    .limit(10);
  for (const row of pending) {
    const { saleId, event, test } = row.payloadJson as Notice;
    const notice = { saleId, event, test };
    let stage = "Consulta de Gumroad";
    let receipt = row.payloadJson as Notice & {
      delivery?: string;
      buyerKey?: string;
    };
    const save = (delivery: string, buyerKey?: string, error?: string) =>
      db
        .update(paymentEvents)
        .set({ payloadJson: { ...notice, delivery, buyerKey, error } })
        .where(eq(paymentEvents.id, row.id));
    try {
      if (notice.saleId === "sample-sale-id") {
        await save("sample");
        continue;
      }
      const sale = await saleDetails(notice.saleId, true);
      const problems = [];
      if (sale.id !== notice.saleId) problems.push("Referencia");
      if (sale.seller_id !== sellerId) problems.push("Vendedor");
      const email = sale.purchase_email ?? sale.email;
      if (sale.purchaser_id !== sellerId && sale.test !== true) {
        const account = await gumroadAccount();
        if (
          sale.test === false ||
          account.user_id !== sellerId ||
          account.email !== email
        )
          problems.push("Correo de la cuenta sin verificar");
      }
      if (sale.product_id !== paymentTestProduct) problems.push("Producto");
      if (sale.price !== PRICE_CENTS || sale.currency !== "USD")
        problems.push(`Precio ${sale.price} ${sale.currency}`);
      if (disposition(sale).status !== "paid" || sale.is_gift_receiver_purchase)
        problems.push("Estado de la venta");
      if (
        !row.receivedAt ||
        Math.abs(Date.parse(sale.created_at) - row.receivedAt.getTime()) >
          3600_000
      )
        problems.push("Fecha");
      if (problems.length) {
        await save("rejected", undefined, problems.join(", "));
        continue;
      }
      stage = "Preparación del ZIP y PDF";
      const [prior] = await db
        .select({ id: paymentEvents.id })
        .from(paymentEvents)
        .where(
          and(
            testSales,
            sql`JSON_UNQUOTE(JSON_EXTRACT(${paymentEvents.payloadJson}, '$.saleId')) = ${sale.id}`,
            sql`JSON_UNQUOTE(JSON_EXTRACT(${paymentEvents.payloadJson}, '$.delivery')) = 'sent'`,
          ),
        )
        .limit(1);
      if (prior) {
        await save("duplicate");
        continue;
      }
      const [beat] = await db
        .select()
        .from(beats)
        .where(
          and(
            eq(beats.slug, paymentTestSlug),
            eq(beats.gumroadProductId, paymentTestProduct),
          ),
        );
      if (beat?.privatePackagePath !== paymentTestPackage)
        throw new Error("Faltan los archivos de prueba.");
      await stat(resolvePrivateMedia(paymentTestPackage));
      await saveLicense(
        {
          publicToken: row.eventId,
          buyerName: sale.full_name || "Comprador de prueba",
          paidAt: new Date(sale.created_at),
          licenseTerms: "Documento de prueba de BITXMUSIC aplicado al audio sintético de este ensayo. No constituye una licencia comercial.",
          test: true,
        },
        beat.title,
      );
      await save("ready", emailKey(email));
      receipt = { ...notice, delivery: "ready", buyerKey: emailKey(email) };
      stage = "Envío del correo";
      await sendAccessLink(email, {
        title: beat.title,
        reference: "test:" + sale.id,
        test: true,
      });
      await save("sent", emailKey(email));
    } catch (error) {
      const detail = deliveryFailure(error, stage);
      await db
        .update(paymentEvents)
        .set({
          payloadJson: { ...receipt, error: detail },
          attempts: row.attempts + 1,
          nextAttemptAt: new Date(
            Date.now() + Math.min(3600, 60 * 2 ** row.attempts) * 1000,
          ),
        })
        .where(eq(paymentEvents.id, row.id));
      console.error("Entrega de prueba pendiente", {
        eventId: row.id,
        attempt: row.attempts + 1,
      });
    }
  }
}
