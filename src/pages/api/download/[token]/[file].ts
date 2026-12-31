import type { APIRoute } from "astro";
import { and, eq, gt, isNull, sql } from "drizzle-orm";
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { Readable } from "node:stream";
import { db } from "../../../../lib/db/client";
import {
  beats,
  downloadGrants,
  downloadLogs,
  orders,
} from "../../../../lib/db/schema";
import { privateHeaders } from "../../../../lib/payments/access";
import { hash, tokenPattern } from "../../../../lib/payments/config";
import { resolvePrivateMedia } from "../../../../lib/storage";

export const prerender = false;

export function parseRange(header: string | null, size: number) {
  if (!header) return { start: 0, end: size - 1 };
  const match = /^bytes=(\d*)-(\d*)$/.exec(header);
  if (!match || (!match[1] && !match[2])) return;
  const start = match[1]
    ? Number(match[1])
    : Math.max(0, size - Number(match[2]));
  const end =
    match[1] && match[2] ? Math.min(size - 1, Number(match[2])) : size - 1;
  if (
    !Number.isSafeInteger(start) ||
    !Number.isSafeInteger(end) ||
    start < 0 ||
    start > end
  )
    return;
  return { start, end };
}

export const GET: APIRoute = async ({ params, request }) => {
  const key = params.file;
  const notFound = () =>
    new Response(null, { status: 404, headers: { ...privateHeaders, "X-Astro-Reroute": "no" } });
  if (
    !params.token ||
    !tokenPattern.test(params.token) ||
    (key !== "paquete.zip" && key !== "licencia.pdf")
  ) {
    return notFound();
  }
  const tokenHash = hash(params.token);
  const [candidate] = await db
    .select({ id: downloadGrants.id, orderId: downloadGrants.orderId })
    .from(downloadGrants)
    .where(eq(downloadGrants.tokenHash, tokenHash));
  if (!candidate) return notFound();

  const rangeHeader = request.headers.get("range");
  const result = await db.transaction(async (tx) => {
    const [order] = await tx
      .select({
        packagePath: orders.packagePath,
        licensePath: orders.licensePdfPath,
      })
      .from(orders)
      .where(and(eq(orders.id, candidate.orderId), eq(orders.status, "paid")))
      .for("update");
    if (!order) return;
    const [grant] = await tx
      .select()
      .from(downloadGrants)
      .where(
        and(
          eq(downloadGrants.id, candidate.id),
          eq(downloadGrants.tokenHash, tokenHash),
          isNull(downloadGrants.revokedAt),
          gt(downloadGrants.expiresAt, new Date()),
        ),
      )
      .for("update");
    if (!grant || grant.downloadsCount >= grant.maxDownloads) return;
    const [owner] = await tx
      .select({ id: beats.id })
      .from(beats)
      .where(eq(beats.soldOrderId, candidate.orderId))
      .limit(1);
    if (!owner) return;
    const relative =
      key === "paquete.zip" ? order.packagePath : order.licensePath;
    if (!relative) return;
    const file = resolvePrivateMedia(relative);
    const fileInfo = await stat(file).catch(() => null);
    if (!fileInfo?.isFile() || fileInfo.size < 1) return;
    const range = parseRange(rangeHeader, fileInfo.size);
    if (!range) return { size: fileInfo.size };
    await tx
      .update(downloadGrants)
      .set({ downloadsCount: sql`${downloadGrants.downloadsCount} + 1` })
      .where(eq(downloadGrants.id, grant.id));
    await tx
      .insert(downloadLogs)
      .values({ grantId: grant.id, fileKey: key, createdAt: new Date() });
    return { file, range, size: fileInfo.size };
  });
  if (!result) return notFound();
  if (!result.file || !result.range)
    return new Response(null, {
      status: 416,
      headers: {
        ...privateHeaders,
        "Content-Range": `bytes */${result.size}`,
      },
    });
  const { start, end } = result.range;
  const stream = Readable.toWeb(
    createReadStream(result.file, { start, end }),
  ) as ReadableStream<Uint8Array>;
  return new Response(stream, {
    status: rangeHeader ? 206 : 200,
    headers: {
      ...privateHeaders,
      "Content-Type":
        key === "paquete.zip" ? "application/zip" : "application/pdf",
      "Content-Disposition": `attachment; filename="${key}"`,
      "Accept-Ranges": "bytes",
      "Content-Length": String(end - start + 1),
      ...(rangeHeader
        ? { "Content-Range": `bytes ${start}-${end}/${result.size}` }
        : {}),
    },
  });
};
