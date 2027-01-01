import type { APIRoute } from "astro";
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import path from "node:path";
import { eq } from "drizzle-orm";
import { db } from "../../../../../../lib/db/client";
import { beats as beatsTable } from "../../../../../../lib/db/schema";
import { readSession } from "../../../../../../lib/auth/session";
import {
  mediaContentType,
  resolvePrivateMedia,
  UploadError,
} from "../../../../../../lib/storage";

export const prerender = false;

const FILENAME_PATTERN = /^[A-Za-z0-9._-]+$/;

export const GET: APIRoute = async ({ params, cookies }) => {
  const email = await readSession(cookies);
  if (!email) {
    return new Response("No autorizado", { status: 401 });
  }

  const fileKey = params.file ?? "";
  if (!/^\d+$/.test(params.id ?? "") || !fileKey || !FILENAME_PATTERN.test(fileKey) || fileKey.includes("..")) {
    return new Response("No encontrado", { status: 404 });
  }

  const rows = await db
    .select({
      privateWavPath: beatsTable.privateWavPath,
      privatePackagePath: beatsTable.privatePackagePath,
    })
    .from(beatsTable)
    .where(eq(beatsTable.id, params.id ? Number(params.id) : 0))
    .limit(1);

  if (rows.length === 0) return new Response("No encontrado", { status: 404 });

  const { privateWavPath, privatePackagePath } = rows[0];
  const referenced = [privateWavPath, privatePackagePath].filter(
    (value): value is string => Boolean(value),
  );
  const relative = referenced.find((value) => path.basename(value) === fileKey);

  if (!relative) return new Response("No encontrado", { status: 404 });

  let filePath: string;
  try {
    filePath = resolvePrivateMedia(relative);
  } catch (error) {
    if (error instanceof UploadError) {
      return new Response("No encontrado", { status: 404 });
    }
    throw error;
  }

  let fileStats;
  try {
    fileStats = await stat(filePath);
  } catch {
    return new Response("No encontrado", { status: 404 });
  }
  if (!fileStats.isFile()) return new Response("No encontrado", { status: 404 });

  const baseName = path.basename(fileKey);

  const stream = createReadStream(filePath);
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      stream.on("data", (chunk: Buffer) => controller.enqueue(chunk));
      stream.on("end", () => controller.close());
      stream.on("error", (error) => controller.error(error));
    },
    cancel() {
      stream.destroy();
    },
  });

  return new Response(body, {
    status: 200,
    headers: {
      "Content-Type": mediaContentType(filePath),
      "Content-Length": String(fileStats.size),
      "Content-Disposition": `inline; filename="${baseName}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
};
