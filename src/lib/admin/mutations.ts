import { eq, ne, and, isNull, sql } from "drizzle-orm";
import { db } from "../db/client";
import { beats as beatsTable, genres as genresTable } from "../db/schema";
import type { BeatInput, GenreInput } from "./validation";
import { purchaseEnabled } from "../payments/config";
import { gumroad, validateProduct } from "../payments/gumroad";
import { hasCatalogPaymentColumns } from "../db/payment-columns";
import {
  getUpload,
  saveCover,
  savePreview,
  savePrivateWav,
  savePrivatePackage,
  saveWaveform,
  UploadError,
} from "../storage";

export class AdminDataError extends Error {}

async function ensureSlugAvailable(slug: string, currentId?: number) {
  const rows = await db
    .select({ id: beatsTable.id })
    .from(beatsTable)
    .where(
      currentId
        ? and(eq(beatsTable.slug, slug), ne(beatsTable.id, currentId))
        : eq(beatsTable.slug, slug),
    )
    .limit(1);
  if (rows.length > 0) {
    throw new AdminDataError("Ya existe un beat con ese slug.");
  }
}

interface MediaUploads {
  cover?: string;
  preview?: string;
  waveform?: string;
  privatePackagePath?: string;
  privateWavPath?: string;
}

async function persistUploads(
  slug: string,
  form: FormData,
): Promise<MediaUploads> {
  const uploads: MediaUploads = {};
  const cover = getUpload(form, "coverFile");
  const preview = getUpload(form, "previewFile");
  const waveform = getUpload(form, "waveformFile");
  const wav = getUpload(form, "wavFile");
  const packageFile = getUpload(form, "packageFile");

  if (cover) uploads.cover = await saveCover(slug, cover);
  if (preview) uploads.preview = await savePreview(slug, preview);
  if (waveform) uploads.waveform = await saveWaveform(slug, waveform);
  if (wav) uploads.privateWavPath = await savePrivateWav(slug, wav);
  if (packageFile)
    uploads.privatePackagePath = await savePrivatePackage(slug, packageFile);

  return uploads;
}

export async function createBeat(
  input: BeatInput,
  form: FormData,
): Promise<number> {
  await ensureSlugAvailable(input.slug);
  const uploads = await persistUploads(input.slug, form);

  const now = new Date();
  const status = "draft";

  const result = await db.insert(beatsTable).values({
    slug: input.slug,
    title: input.title,
    genreId: input.genreId,
    bpm: input.bpm,
    musicalKey: input.musicalKey,
    mood: input.mood || null,
    tags: input.tags,
    description: input.description || null,
    priceUsdCents: input.price,
    status,
    coverPath: uploads.cover ?? null,
    previewPath: uploads.preview ?? null,
    waveformPath: uploads.waveform ?? null,
    privateWavPath: uploads.privateWavPath ?? null,
    privatePackagePath: uploads.privatePackagePath ?? null,
    samplesCleared: true,
    createdAt: now,
  });

  return Number(result[0].insertId);
}

export async function updateBeat(
  id: number,
  input: BeatInput,
  form: FormData,
): Promise<void> {
  const ready = await hasCatalogPaymentColumns();
  const existing = await db
    .select({
      id: beatsTable.id, status: beatsTable.status,
      product: ready ? beatsTable.gumroadProductId : sql<null>`null`, price: beatsTable.priceUsdCents,
    })
    .from(beatsTable)
    .where(eq(beatsTable.id, id))
    .limit(1);

  if (existing.length === 0) throw new AdminDataError("El beat no existe.");
  if (existing[0].status === "sold") {
    throw new AdminDataError(
      "Un beat vendido no se puede editar desde el panel.",
    );
  }
  if (existing[0].product && input.price !== existing[0].price) {
    throw new AdminDataError("Un beat asociado a Gumroad debe conservar su precio validado.");
  }

  await ensureSlugAvailable(input.slug, id);
  const uploads = await persistUploads(input.slug, form);

  const [updated] = await db
    .update(beatsTable)
    .set({
      slug: input.slug,
      title: input.title,
      genreId: input.genreId,
      bpm: input.bpm,
      musicalKey: input.musicalKey,
      mood: input.mood || null,
      tags: input.tags,
      description: input.description || null,
      priceUsdCents: input.price,
      ...(uploads.cover ? { coverPath: uploads.cover } : {}),
      ...(uploads.preview ? { previewPath: uploads.preview } : {}),
      ...(uploads.waveform ? { waveformPath: uploads.waveform } : {}),
      ...(uploads.privateWavPath
        ? { privateWavPath: uploads.privateWavPath }
        : {}),
      ...(uploads.privatePackagePath
        ? { privatePackagePath: uploads.privatePackagePath }
        : {}),
    })
    .where(and(eq(beatsTable.id, id), ready ? isNull(beatsTable.soldOrderId) : undefined, ne(beatsTable.status, "sold")));
  if (!updated.affectedRows) throw new AdminDataError("El beat cambió de estado mientras lo editabas.");
}

export async function changeBeatStatus(
  id: number,
  status: "draft" | "available" | "sold" | "archived",
): Promise<void> {
  const ready = await hasCatalogPaymentColumns();
  const rows = await db
    .select({
      id: beatsTable.id,
      status: beatsTable.status,
      coverPath: beatsTable.coverPath,
      previewPath: beatsTable.previewPath,
      packagePath: beatsTable.privatePackagePath,
      productId: ready ? beatsTable.gumroadProductId : sql<null>`null`,
      checkoutUrl: ready ? beatsTable.gumroadCheckoutUrl : sql<null>`null`,
      soldOrderId: ready ? beatsTable.soldOrderId : sql<null>`null`,
    })
    .from(beatsTable)
    .where(eq(beatsTable.id, id))
    .limit(1);

  if (rows.length === 0) throw new AdminDataError("El beat no existe.");
  const current = rows[0];

  if ((current.status === "sold" || current.soldOrderId !== null) && status !== "sold" && status !== "archived") {
    throw new AdminDataError(
      "Un beat vendido no puede volver al catálogo desde el panel.",
    );
  }

  if (status === "available") {
    if (!current.coverPath) {
      throw new AdminDataError(
        "Sube una portada antes de publicar el beat.",
      );
    }
    if (!current.previewPath) {
      throw new AdminDataError(
        "Sube un preview MP3 antes de publicar el beat.",
      );
    }
    if (current.productId && purchaseEnabled()) {
      if (!current.packagePath || !current.checkoutUrl) {
        throw new AdminDataError("El beat necesita un ZIP privado y un enlace de Gumroad.");
      }
      try {
        await validateProduct(current.productId, current.checkoutUrl, true);
      } catch {
        throw new AdminDataError("Verifica que el producto de Gumroad esté publicado con USD 60 y una sola unidad.");
      }
    }
  } else if (current.productId && ["archived", "draft", "sold"].includes(status)) {
    try {
      await gumroad.disableProduct(current.productId);
    } catch {
      throw new AdminDataError("Gumroad no confirmó que su oferta esté retirada.");
    }
  }

  const now = new Date();
  const [updated] = await db
    .update(beatsTable)
    .set({
      status,
      publishedAt: status === "available" ? now : undefined,
    })
    .where(and(eq(beatsTable.id, id), eq(beatsTable.status, current.status),
      ready && (status === "available" || status === "draft") ? isNull(beatsTable.soldOrderId) : undefined));
  if (!updated.affectedRows) throw new AdminDataError("El beat cambió de estado mientras lo editabas.");
}

export async function deleteBeat(id: number): Promise<void> {
  const ready = await hasCatalogPaymentColumns();
  const rows = await db
    .select({ status: beatsTable.status, product: ready ? beatsTable.gumroadProductId : sql<null>`null` })
    .from(beatsTable)
    .where(eq(beatsTable.id, id))
    .limit(1);
  if (rows.length === 0) throw new AdminDataError("El beat no existe.");
  if (rows[0].status !== "draft") {
    throw new AdminDataError(
      "Solo puedes eliminar beats en borrador. Archiva los publicados.",
    );
  }
  if (rows[0].product) throw new AdminDataError("Archiva los beats asociados a Gumroad.");
  await db.delete(beatsTable).where(and(eq(beatsTable.id, id), eq(beatsTable.status, "draft"),
    ready ? and(isNull(beatsTable.gumroadProductId), isNull(beatsTable.soldOrderId)) : undefined));
}

export async function createGenre(input: GenreInput): Promise<number> {
  const existing = await db
    .select({ id: genresTable.id })
    .from(genresTable)
    .where(eq(genresTable.slug, input.slug))
    .limit(1);
  if (existing.length > 0) {
    throw new AdminDataError("Ya existe un género con ese slug.");
  }
  const result = await db.insert(genresTable).values({
    slug: input.slug,
    name: input.name,
    description: input.description || null,
    seoTitle: input.seoTitle || null,
    seoDescription: input.seoDescription || null,
    accentColor: input.accentColor,
    sortOrder: input.sortOrder,
  });
  return Number(result[0].insertId);
}

export { UploadError };
