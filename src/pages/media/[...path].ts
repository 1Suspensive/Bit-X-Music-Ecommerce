import type { APIRoute } from "astro";
import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { mediaContentType, resolvePublicMedia } from "../../lib/storage";

export const prerender = false;

export const GET: APIRoute = async ({ params }) => {
  const relative = params.path ?? "";
  if (!relative) return new Response("No encontrado", { status: 404 });

  let filePath: string;
  try {
    filePath = resolvePublicMedia(relative);
  } catch {
    return new Response("No encontrado", { status: 404 });
  }

  let fileStats;
  try {
    fileStats = await stat(filePath);
  } catch {
    return new Response("No encontrado", { status: 404 });
  }
  if (!fileStats.isFile()) return new Response("No encontrado", { status: 404 });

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
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
};
