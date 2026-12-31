import type { AstroCookies } from "astro";
import { and, desc, eq, gt, isNull, sql } from "drizzle-orm";
import { createHmac } from "node:crypto";
import { z } from "zod";
import { db } from "../db/client";
import {
  beats,
  buyerTokens,
  downloadGrants,
  orderJobs,
  orders,
  requestLimits,
} from "../db/schema";
import {
  duration,
  hash,
  providerName,
  queueTimestamp,
  requiredEnv,
  SITE_ORIGIN,
  token,
  tokenPattern,
} from "./config";
import { sendAccessLink } from "./mail";
import { acceptedContract, contractSnapshot, englishContractSnapshot, requiresAcceptance } from "./contract";
import type { Language } from "../locale";
import { testDelivery } from "./test-delivery";

const buyerCookie = "bitx_buyer";
const sessionSeconds = 30 * 60;
export const privateHeaders = {
  "Cache-Control": "private, no-store",
  "Referrer-Policy": "no-referrer",
  "X-Robots-Tag": "noindex, nofollow",
};

// A no-referrer policy makes browsers send Origin: null on form submissions.
// Send only the origin, keeping order paths and recovery keys out of Referer.
export const privateFormHeaders = {
  ...privateHeaders,
  "Referrer-Policy": "strict-origin",
};

export const emailInput = z
  .string()
  .trim()
  .email()
  .max(160)
  .transform((email) => email.toLowerCase());
export const buyerNameInput = z
  .string()
  .trim()
  .min(2)
  .max(160)
  .regex(/^[^\p{Cc}\p{Cf}]+$/u);

export function sameOrigin(request: Request, localUrl: URL) {
  const origin = request.headers.get("origin");
  return (
    origin === null || origin === localUrl.origin || origin === SITE_ORIGIN()
  );
}

export async function withinLimit(
  scope: string,
  value: string,
  max: number,
  seconds: number,
) {
  const bucket = Math.floor(Date.now() / (seconds * 1000));
  const key = hash(JSON.stringify([scope, value, bucket]));
  return db.transaction(async (tx) => {
    await tx
      .insert(requestLimits)
      .values({
        key,
        count: 1,
        expiresAt: new Date((bucket + 1) * seconds * 1000),
      })
      .onDuplicateKeyUpdate({
        set: { count: sql`${requestLimits.count} + 1` },
      });
    const [row] = await tx
      .select({ count: requestLimits.count })
      .from(requestLimits)
      .where(eq(requestLimits.key, key));
    return row.count <= max;
  });
}

export async function activeBuyerOrders(email: string) {
  return db
    .select({ order: orders, title: beats.title })
    .from(orders)
    .innerJoin(
      beats,
      and(eq(beats.id, orders.beatId), eq(beats.soldOrderId, orders.id)),
    )
    .where(
      and(
        eq(orders.provider, providerName),
        eq(orders.buyerEmail, email),
        eq(orders.status, "paid"),
      ),
    )
    .orderBy(desc(orders.paidAt));
}

export async function requestRecovery(email: string, language: Language = "es") {
  const [existing] = await db
    .select({ id: orders.id })
    .from(orders)
    .innerJoin(
      beats,
      and(eq(beats.id, orders.beatId), eq(beats.soldOrderId, orders.id)),
    )
    .where(
      and(
        eq(orders.buyerEmail, email),
        eq(orders.provider, providerName),
        eq(orders.status, "paid"),
      ),
    )
    .limit(1);
  if (!existing && !(await testDelivery(email))) return;
  await sendAccessLink(email, undefined, language);
}

export async function consumeRecovery(
  value: string,
  cookies: AstroCookies,
  secure: boolean,
) {
  if (!tokenPattern.test(value)) return false;
  const session = token();
  const now = new Date();
  const accepted = await db.transaction(async (tx) => {
    const tokenHash = hash(value);
    const [link] = await tx
      .select()
      .from(buyerTokens)
      .where(
        and(
          eq(buyerTokens.tokenHash, tokenHash),
          eq(buyerTokens.kind, "link"),
          gt(buyerTokens.expiresAt, now),
        ),
      )
      .for("update");
    if (!link) return false;
    await tx.delete(buyerTokens).where(eq(buyerTokens.tokenHash, tokenHash));
    await tx.insert(buyerTokens).values({
      tokenHash: hash(session),
      email: link.email,
      kind: "session",
      expiresAt: new Date(now.getTime() + sessionSeconds * 1000),
    });
    return true;
  });
  if (accepted) {
    cookies.set(buyerCookie, session, {
      path: "/",
      httpOnly: true,
      secure,
      sameSite: "lax",
      maxAge: sessionSeconds,
    });
  }
  return accepted;
}

export async function buyerEmail(cookies: AstroCookies) {
  const value = cookies.get(buyerCookie)?.value;
  if (!value || !tokenPattern.test(value)) return;
  const [session] = await db
    .select({ email: buyerTokens.email })
    .from(buyerTokens)
    .where(
      and(
        eq(buyerTokens.tokenHash, hash(value)),
        eq(buyerTokens.kind, "session"),
        gt(buyerTokens.expiresAt, new Date()),
      ),
    );
  return session?.email;
}

export async function buyerOrder(email: string, publicToken: string) {
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(publicToken)) return;
  const [data] = await db
    .select({ order: orders, title: beats.title })
    .from(orders)
    .innerJoin(
      beats,
      and(eq(beats.id, orders.beatId), eq(beats.soldOrderId, orders.id)),
    )
    .where(
      and(
        eq(orders.buyerEmail, email),
        eq(orders.publicToken, publicToken),
        eq(orders.status, "paid"),
        eq(orders.provider, providerName),
      ),
    );
  return data?.order.publicToken === publicToken ? data : undefined;
}

export async function acceptOrderContract(orderId: number, email: string, name: string, version: string) {
  if (!buyerNameInput.safeParse(name).success) return false;
  return db.transaction(async (tx) => {
    const [order] = await tx.select().from(orders).where(and(
      eq(orders.id, orderId),
      eq(orders.buyerEmail, email),
      eq(orders.status, "paid"),
      eq(orders.provider, providerName),
    )).for("update");
    if (!order?.licenseTerms || !requiresAcceptance(order.licenseTerms) || order.licensePdfPath) return false;
    const snapshot = order.licenseTerms === contractSnapshot && version === hash(englishContractSnapshot)
      ? englishContractSnapshot
      : order.licenseTerms;
    if (hash(snapshot) !== version) return false;
    const now = queueTimestamp();
    await tx.update(orders).set({
      buyerName: name,
      licenseTerms: acceptedContract(snapshot, name, now, "pedido"),
    }).where(eq(orders.id, orderId));
    await tx.update(orderJobs).set({ nextAttemptAt: now }).where(and(
      eq(orderJobs.orderId, orderId),
      eq(orderJobs.kind, "license"),
      isNull(orderJobs.completedAt),
    ));
    return true;
  });
}

export async function setBuyerName(
  orderId: number,
  email: string,
  name: string,
) {
  const now = queueTimestamp();
  await db.transaction(async (tx) => {
    const [result] = await tx
      .update(orders)
      .set({ buyerName: name })
      .where(
        and(
          eq(orders.id, orderId),
          eq(orders.buyerEmail, email),
          eq(orders.status, "paid"),
          isNull(orders.buyerName),
        ),
      );
    if (!result.affectedRows) return;
    await tx
      .update(orderJobs)
      .set({ nextAttemptAt: now })
      .where(
        and(
          eq(orderJobs.orderId, orderId),
          eq(orderJobs.kind, "license"),
          isNull(orderJobs.completedAt),
        ),
      );
  });
}

export async function issueGrant(orderId: number, email: string) {
  const secret = requiredEnv("SESSION_SECRET");
  const downloadToken = (grantId: number) =>
    createHmac("sha256", secret)
      .update(`bitx:download:${orderId}:${grantId}`)
      .digest("base64url");
  return db.transaction(async (tx) => {
    const [order] = await tx
      .select()
      .from(orders)
      .where(
        and(
          eq(orders.id, orderId),
          eq(orders.buyerEmail, email),
          eq(orders.status, "paid"),
          eq(orders.provider, providerName),
        ),
      )
      .for("update");
    if (!order?.packagePath || !order.licensePdfPath) return;
    const now = new Date();
    const [current] = await tx
      .select()
      .from(downloadGrants)
      .where(
        and(
          eq(downloadGrants.orderId, orderId),
          isNull(downloadGrants.revokedAt),
          gt(downloadGrants.expiresAt, now),
        ),
      )
      .orderBy(desc(downloadGrants.id))
      .limit(1)
      .for("update");
    if (current) {
      const value = downloadToken(current.id);
      if (current.tokenHash === hash(value)) {
        return current.downloadsCount < current.maxDownloads
          ? value
          : undefined;
      }
      await tx
        .update(downloadGrants)
        .set({ revokedAt: now })
        .where(eq(downloadGrants.id, current.id));
    }
    const [insert] = await tx.insert(downloadGrants).values({
      orderId,
      tokenHash: hash(token()),
      createdAt: now,
      maxDownloads: duration("DOWNLOAD_MAX_PER_GRANT", 10, 1, 100),
      expiresAt: new Date(
        now.getTime() +
          duration("DOWNLOAD_TOKEN_TTL_DAYS", 14, 1, 90) * 86_400_000,
      ),
    });
    const value = downloadToken(insert.insertId);
    await tx
      .update(downloadGrants)
      .set({ tokenHash: hash(value) })
      .where(eq(downloadGrants.id, insert.insertId));
    return value;
  });
}
