import { and, eq } from "drizzle-orm";
import { db } from "../db/client";
import { beats, orders, orderJobs } from "../db/schema";
import { paymentTestSlug } from "./config";
import { testStatus } from "./test-delivery";

// Report delivery readiness without disclosing buyer details or issuing access.
export async function deliveryReady(slug: string, since: number) {
  if (!/^[a-z0-9-]{1,128}$/.test(slug)) return false;
  if (slug === paymentTestSlug) {
    if (!Number.isSafeInteger(since) || since <= 0) return false;
    const event = (await testStatus())?.event;
    return event?.delivery === "sent" && !!event.receivedAt &&
      event.receivedAt.getTime() >= since;
  }
  const [sale] = await db.select({ sent: orderJobs.completedAt })
    .from(beats)
    .innerJoin(orders, eq(orders.id, beats.soldOrderId))
    .innerJoin(orderJobs, and(eq(orderJobs.orderId, orders.id), eq(orderJobs.kind, "email")))
    .where(and(eq(beats.slug, slug), eq(beats.status, "sold"), eq(orders.status, "paid")))
    .limit(1);
  return Boolean(sale?.sent);
}
