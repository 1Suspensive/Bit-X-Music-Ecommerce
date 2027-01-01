import { and, asc, eq, isNotNull, isNull, lt, lte, or, sql } from "drizzle-orm";
import type { RowDataPacket } from "mysql2";
import { z } from "zod";
import { db, pool } from "../db/client";
import {
  beats,
  adminSessions,
  buyerTokens,
  checkoutAcceptances,
  orderJobs,
  orders,
  paymentEvents,
  requestLimits,
} from "../db/schema";
import { paymentTestProduct, providerName, requiredEnv } from "./config";
import { readEnv } from "../env";
import { gumroad, saleId, successfulSales } from "./gumroad";
import { saveLicense } from "./license";
import { sendAccessLink } from "./mail";
import { processTestDeliveries } from "./test-delivery";
import { contractLanguage, requiresAcceptance } from "./contract";
import { applyVerifiedSale } from "./orders";

const payload = z.object({ saleId, test: z.boolean().optional() });
const day = 86_400_000;
const pending = (date: Date) => new Date(date.getTime() - 5 * 60_000);

function retry(attempts: number) {
  return new Date(
    Date.now() + Math.min(3600, 30 * 2 ** Math.min(attempts, 7)) * 1000,
  );
}

async function syncSale(
  reference: string,
  sellerId: string,
  confirmed = false,
) {
  const sale = await gumroad.verifiedSale(reference, sellerId, confirmed);
  if (sale) await applyVerifiedSale(sale);
}

async function processEvents(sellerId: string) {
  const rows = await db
    .select()
    .from(paymentEvents)
    .where(
      and(
        eq(paymentEvents.provider, providerName),
        isNull(paymentEvents.processedAt),
        lte(paymentEvents.nextAttemptAt, new Date()),
      ),
    )
    .orderBy(asc(paymentEvents.nextAttemptAt), asc(paymentEvents.id))
    .limit(50);
  for (const row of rows) {
    try {
      const { saleId: reference, test } = payload.parse(row.payloadJson);
      if (test) {
        await db.update(paymentEvents).set({ processedAt: new Date() }).where(eq(paymentEvents.id, row.id));
        continue;
      }
      const [existing] = await db
        .select({ id: orders.id })
        .from(orders)
        .where(
          and(
            eq(orders.provider, providerName),
            eq(orders.providerReference, reference),
          ),
        )
        .limit(1);
      await syncSale(reference, sellerId, Boolean(existing));
      await db
        .update(paymentEvents)
        .set({ processedAt: new Date() })
        .where(eq(paymentEvents.id, row.id));
    } catch {
      await db
        .update(paymentEvents)
        .set({
          attempts: row.attempts + 1,
          nextAttemptAt: retry(row.attempts),
        })
        .where(eq(paymentEvents.id, row.id));
      console.error("Reintento de aviso Gumroad", {
        eventId: row.id,
        attempt: row.attempts + 1,
      });
    }
  }
}

async function reconcile(sellerId: string) {
  const now = new Date();
  const mapped = await db
    .select({
      id: beats.id,
      productId: beats.gumroadProductId,
      last: beats.salesReconciledAt,
    })
    .from(beats)
    .where(
      and(
        isNotNull(beats.gumroadProductId),
        or(
          isNull(beats.salesReconciledAt),
          lt(beats.salesReconciledAt, pending(now)),
        ),
      ),
    );
  for (const beat of mapped) {
    if (!beat.productId || beat.productId === paymentTestProduct ||
        readEnv("PAYMENTS_TEST_ONLY") !== "false") continue;
    try {
      const after = beat.last
        ? new Date(beat.last.getTime() - 2 * day).toISOString().slice(0, 10)
        : undefined;
      for await (const sale of successfulSales(beat.productId, after)) {
        await syncSale(sale.id, sellerId, true);
      }
      await db
        .update(beats)
        .set({ salesReconciledAt: now })
        .where(eq(beats.id, beat.id));
    } catch {
      console.error("Conciliación Gumroad pendiente", { beatId: beat.id });
    }
  }
  const older = await db
    .select({ id: orders.id, sale: orders.providerReference })
    .from(orders)
    .where(
      and(
        eq(orders.provider, providerName),
        isNotNull(orders.providerReference),
        or(
          isNull(orders.paymentCheckedAt),
          lt(orders.paymentCheckedAt, new Date(now.getTime() - day)),
        ),
      ),
    )
    .orderBy(asc(orders.paymentCheckedAt), asc(orders.id))
    .limit(50);
  for (const order of older) {
    if (!order.sale) continue;
    try {
      await syncSale(order.sale, sellerId, true);
    } catch {
      console.error("Revisión periódica Gumroad pendiente", {
        orderId: order.id,
      });
    } finally {
      await db
        .update(orders)
        .set({ paymentCheckedAt: now })
        .where(eq(orders.id, order.id));
    }
  }
}

async function processJobs() {
  const jobs = await db
    .select()
    .from(orderJobs)
    .where(
      and(
        isNull(orderJobs.completedAt),
        lte(orderJobs.nextAttemptAt, new Date()),
      ),
    )
    .orderBy(asc(orderJobs.nextAttemptAt), asc(orderJobs.id))
    .limit(100);
  for (const job of jobs) {
    try {
      const [data] = await db
        .select({ order: orders, beat: beats })
        .from(orders)
        .innerJoin(beats, eq(beats.id, orders.beatId))
        .where(eq(orders.id, job.orderId));
      if (!data) throw new Error("Falta el pedido.");
      const { order, beat } = data;
      const pendingContract = requiresAcceptance(order.licenseTerms);
      if (job.kind === "disable") {
        if (!beat.gumroadProductId)
          throw new Error("Falta el producto Gumroad.");
        await gumroad.disableProduct(beat.gumroadProductId);
      } else {
        if (
          order.status !== "paid" ||
          beat.soldOrderId !== order.id ||
          (job.kind === "license" && (!order.buyerName || pendingContract))
        ) {
          await db
            .update(orderJobs)
            .set({ nextAttemptAt: new Date(Date.now() + 3600_000) })
            .where(eq(orderJobs.id, job.id));
          continue;
        }
        if (job.kind === "license" && !order.licensePdfPath) {
          const terms = order.licenseTerms;
          if (!terms || !order.buyerName || !order.paidAt)
            throw new Error("Faltan datos de licencia.");
          const file = await saveLicense(
            {
              publicToken: order.publicToken,
              buyerName: order.buyerName,
              licenseTerms: terms,
              paidAt: order.paidAt,
            },
            beat.title,
          );
          await db
            .update(orders)
            .set({ licensePdfPath: file })
            .where(eq(orders.id, order.id));
        }
        if (job.kind === "email") {
          if ((!order.licensePdfPath && !pendingContract) || !order.packagePath)
            throw new Error("Los archivos del pedido todavía no están listos.");
          await sendAccessLink(order.buyerEmail, {
            title: beat.title,
            reference: order.publicToken,
            pendingContract,
          }, contractLanguage(order.licenseTerms));
        }
      }
      await db
        .update(orderJobs)
        .set({ completedAt: new Date() })
        .where(eq(orderJobs.id, job.id));
    } catch {
      await db
        .update(orderJobs)
        .set({
          attempts: job.attempts + 1,
          nextAttemptAt: retry(job.attempts),
        })
        .where(eq(orderJobs.id, job.id));
      console.error("Reintento de entrega Gumroad", {
        jobId: job.id,
        kind: job.kind,
        attempt: job.attempts + 1,
      });
    }
  }
}

export async function runPaymentWorker() {
  const sellerId = saleId.parse(requiredEnv("GUMROAD_SELLER_ID"));
  const connection = await pool.getConnection();
  try {
    const [lock] = await connection.query<
      (RowDataPacket & { acquired: number })[]
    >(
      "SELECT GET_LOCK(CONCAT('bitx-payments-', LEFT(SHA2(DATABASE(), 256), 40)), 0) AS acquired",
    );
    if (lock[0]?.acquired !== 1) return;
    try {
      await connection.query("SET SESSION wait_timeout = 300");
      await processEvents(sellerId);
      await reconcile(sellerId);
      await processJobs();
      await processTestDeliveries(sellerId);
      await db.delete(checkoutAcceptances).where(
        lt(checkoutAcceptances.acceptedAt, new Date(Date.now() - 2 * day)),
      );
      await db.delete(adminSessions).where(lt(adminSessions.expiresAt, new Date()));
      await db.delete(buyerTokens).where(lt(buyerTokens.expiresAt, new Date()));
      await db
        .delete(requestLimits)
        .where(sql`${requestLimits.expiresAt} < UTC_TIMESTAMP()`);
    } finally {
      await connection.query(
        "SELECT RELEASE_LOCK(CONCAT('bitx-payments-', LEFT(SHA2(DATABASE(), 256), 40)))",
      );
    }
  } finally {
    connection.release();
  }
}
