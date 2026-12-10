import { and, eq, inArray, isNull, ne } from "drizzle-orm";
import { readFile } from "node:fs/promises";
import { db } from "../db/client";
import { beats, downloadGrants, orderJobs, orders } from "../db/schema";
import { readEnv } from "../env";
import {
  paymentTestSlug,
  PRICE_CENTS,
  providerName,
  queueTimestamp,
  token,
} from "./config";
import type { GumroadSale } from "./gumroad";

export async function licenseTerms() {
  const file = readEnv("LICENSE_TERMS_PATH");
  if (readEnv("PAYMENTS_TEST_ONLY") === "true") {
    return "Documento de prueba de BITX MUSIC aplicado al audio sintético de este ensayo. No constituye una licencia comercial.";
  }
  if (!file) return null;
  const terms = (await readFile(file, "utf8")).trim();
  if (terms.length < 20 || Buffer.byteLength(terms, "utf8") > 24_000) {
    throw new Error(
      "La plantilla de licencia debe contener entre 20 caracteres y 24 KB.",
    );
  }
  return terms;
}

export function disposition(sale: GumroadSale) {
  if (sale.refunded) return { status: "refunded", reason: null } as const;
  if (sale.is_gift_sender_purchase || sale.giftee_email || sale.gifter_email) {
    return { status: "review", reason: "gift" } as const;
  }
  if (sale.partially_refunded)
    return { status: "review", reason: "partial_refund" } as const;
  if (sale.chargedback || (sale.disputed && !sale.dispute_won)) {
    return { status: "disputed", reason: null } as const;
  }
  if (
    sale.access_revoked ||
    sale.price !== PRICE_CENTS ||
    sale.currency !== "USD" ||
    sale.quantity !== 1 ||
    sale.is_recurring_billing ||
    sale.is_bundle_purchase ||
    sale.is_bundle_product_purchase ||
    sale.is_additional_contribution
  ) {
    return { status: "review", reason: "sale_details" } as const;
  }
  return { status: "paid", reason: null } as const;
}

export async function applyVerifiedSale(sale: GumroadSale) {
  // A mail, PDF, or configuration failure must not leave an already purchased beat available.
  const terms = await licenseTerms().catch(() => null);
  const now = queueTimestamp();
  return db.transaction(async (tx) => {
    const [beat] = await tx
      .select()
      .from(beats)
      .where(eq(beats.gumroadProductId, sale.product_id))
      .for("update");
    if (
      !beat ||
      beat.gumroadProductId !== sale.product_id ||
      (readEnv("PAYMENTS_TEST_ONLY") === "true" &&
        beat.slug !== paymentTestSlug)
    )
      return;

    const [current] = await tx
      .select()
      .from(orders)
      .where(
        and(
          eq(orders.provider, providerName),
          eq(orders.providerReference, sale.id),
        ),
      )
      .for("update");
    if (
      current &&
      (current.beatId !== beat.id || current.providerReference !== sale.id)
    ) {
      throw new Error("La venta verificada tiene una asociación conflictiva.");
    }

    const providerState = disposition(sale);
    let {
      status,
      reason,
    }: { status: typeof orders.$inferSelect.status; reason: string | null } =
      providerState;
    if (current?.status === "refunded") status = "refunded";
    if (status === "paid") {
      if (
        (beat.soldOrderId !== null && beat.soldOrderId !== current?.id) ||
        (beat.status === "sold" && beat.soldOrderId === null)
      ) {
        status = "review";
        reason = "duplicate_charge";
      } else if (current?.status === "review") {
        status = "review";
        reason = current.reviewReason;
      } else if (current?.status === "disputed" && !sale.dispute_won) {
        status = "disputed";
      } else if (current && current.buyerEmail.toLowerCase() !== sale.email) {
        status = "review";
        reason = "buyer_changed";
      } else if (
        beat.soldOrderId === null &&
        (!beat.privatePackagePath ||
          beat.priceUsdCents !== PRICE_CENTS ||
          !["available", "archived"].includes(beat.status))
      ) {
        status = "review";
        reason = "catalog_state";
      }
    }
    if (status === "paid" && beat.soldOrderId === null) {
      const [hold] = await tx
        .select({ id: orders.id })
        .from(orders)
        .where(
          and(
            eq(orders.beatId, beat.id),
            inArray(orders.status, ["review", "refunded", "disputed"]),
            current ? ne(orders.id, current.id) : undefined,
          ),
        )
        .limit(1);
      if (hold) {
        status = "review";
        reason = "previous_payment";
      }
    }

    let orderId = current?.id;
    if (current) {
      await tx
        .update(orders)
        .set({
          status,
          reviewReason: reason,
          paymentCheckedAt: now,
          paidAt:
            status === "paid"
              ? (current.paidAt ?? new Date(sale.created_at))
              : current.paidAt,
          packagePath:
            status === "paid"
              ? (current.packagePath ?? beat.privatePackagePath)
              : current.packagePath,
          licenseTerms:
            status === "paid"
              ? (current.licenseTerms ?? terms)
              : current.licenseTerms,
        })
        .where(eq(orders.id, current.id));
      if (status !== "paid") {
        await tx
          .update(downloadGrants)
          .set({ revokedAt: now })
          .where(
            and(
              eq(downloadGrants.orderId, current.id),
              isNull(downloadGrants.revokedAt),
            ),
          );
      }
    } else {
      const [insert] = await tx.insert(orders).values({
        publicToken: token(),
        beatId: beat.id,
        buyerEmail: sale.email,
        buyerName: sale.full_name || null,
        amountCents: sale.price,
        currency: sale.currency,
        provider: providerName,
        providerReference: sale.id,
        status,
        reviewReason: reason,
        paidAt: status === "paid" ? new Date(sale.created_at) : null,
        createdAt: now,
        packagePath: status === "paid" ? beat.privatePackagePath : null,
        licenseTerms: status === "paid" ? terms : null,
        paymentCheckedAt: now,
      });
      orderId = insert.insertId;
    }
    if (orderId === undefined)
      throw new Error("No se pudo identificar el pedido.");

    if (status === "paid" && beat.soldOrderId === null) {
      await tx
        .update(beats)
        .set({ status: "sold", soldAt: now, soldOrderId: orderId })
        .where(eq(beats.id, beat.id));
    } else if (beat.soldOrderId === null && beat.status !== "sold") {
      await tx
        .update(beats)
        .set({ status: "archived" })
        .where(eq(beats.id, beat.id));
    }

    const kinds =
      status === "paid"
        ? (["disable", "license", "email"] as const)
        : (["disable"] as const);
    await tx
      .insert(orderJobs)
      .values(kinds.map((kind) => ({ orderId, kind, nextAttemptAt: now })))
      .onDuplicateKeyUpdate({ set: { orderId } });
    if (status === "review" && current?.status !== "review") {
      console.warn("Pedido Gumroad requiere revisión", { orderId, reason });
    }
    return orderId;
  });
}
