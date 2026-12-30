import { createHmac } from "node:crypto";
import { and, asc, desc, eq, gte, lte, sql } from "drizzle-orm";
import { stat } from "node:fs/promises";
import { db } from "../db/client";
import { beats, orders, paymentEvents } from "../db/schema";
import { readEnv } from "../env";
import { resolvePrivateMedia } from "../storage";
import {
  paymentTestPackage,
  paymentTestProduct,
  paymentTestSlug,
  providerName,
  requiredEnv,
} from "./config";
import { saleDetails } from "./gumroad";
import { saveLicense } from "./license";
import { sendAccessLink } from "./mail";
import { disposition, licenseTerms } from "./orders";

const day = 86_400_000;
const testMode = () => readEnv("PAYMENTS_TEST_ONLY") === "true";
const emailKey = (email: string) =>
  createHmac("sha256", requiredEnv("SESSION_SECRET"))
    .update("bitx:test:" + email)
    .digest("hex");

type Notice = { saleId: string; event: string; test: boolean };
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
      delivery: sql<
        string | null
      >`JSON_UNQUOTE(JSON_EXTRACT(${paymentEvents.payloadJson}, '$.delivery'))`,
    })
    .from(paymentEvents)
    .where(
      and(
        testSales,
        sql`JSON_UNQUOTE(JSON_EXTRACT(${paymentEvents.payloadJson}, '$.saleId')) <> 'sample-sale-id'`,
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
        gte(paymentEvents.receivedAt, new Date(Date.now() - day)),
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
        lte(paymentEvents.nextAttemptAt, new Date()),
        sql`COALESCE(JSON_UNQUOTE(JSON_EXTRACT(${paymentEvents.payloadJson}, '$.delivery')), 'pending') IN ('pending', 'ready')`,
      ),
    )
    .orderBy(asc(paymentEvents.id))
    .limit(10);
  for (const row of pending) {
    const notice = row.payloadJson as Notice;
    const save = (delivery: string, buyerKey?: string) =>
      db
        .update(paymentEvents)
        .set({ payloadJson: { ...notice, delivery, buyerKey } })
        .where(eq(paymentEvents.id, row.id));
    try {
      if (notice.saleId === "sample-sale-id") {
        await save("sample");
        continue;
      }
      const sale = await saleDetails(notice.saleId);
      if (
        sale.id !== notice.saleId ||
        sale.seller_id !== sellerId ||
        (sale.purchaser_id !== sellerId && sale.test !== true) ||
        sale.product_id !== paymentTestProduct ||
        disposition(sale).status !== "paid" ||
        sale.is_gift_receiver_purchase ||
        !row.receivedAt ||
        Math.abs(Date.parse(sale.created_at) - row.receivedAt.getTime()) >
          3600_000
      ) {
        await save("ignored");
        continue;
      }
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
      const terms = await licenseTerms();
      if (!terms || beat?.privatePackagePath !== paymentTestPackage)
        throw new Error("Faltan los archivos de prueba.");
      await stat(resolvePrivateMedia(paymentTestPackage));
      const email = sale.purchase_email ?? sale.email;
      await saveLicense(
        {
          publicToken: row.eventId,
          buyerName: sale.full_name || "Comprador de prueba",
          paidAt: new Date(sale.created_at),
          licenseTerms: terms,
          test: true,
        },
        beat.title,
      );
      await save("ready", emailKey(email));
      await sendAccessLink(email, {
        title: beat.title,
        reference: "test:" + sale.id,
        test: true,
      });
      await save("sent", emailKey(email));
    } catch {
      await db
        .update(paymentEvents)
        .set({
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
