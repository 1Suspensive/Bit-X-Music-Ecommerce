import { eq, ne, and } from "drizzle-orm";
import { db } from "../db/client";
import { beats as beatsTable, genres as genresTable } from "../db/schema";
import type { BeatInput, GenreInput } from "./validation";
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
  const existing = await db
    .select({ id: beatsTable.id, status: beatsTable.status })
    .from(beatsTable)
    .where(eq(beatsTable.id, id))
    .limit(1);

  if (existing.length === 0) throw new AdminDataError("El beat no existe.");
  if (existing[0].status === "sold") {
    throw new AdminDataError(
      "Un beat vendido no se puede editar desde el panel.",
    );
  }

  await ensureSlugAvailable(input.slug, id);
  const uploads = await persistUploads(input.slug, form);

  await db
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
    .where(eq(beatsTable.id, id));
}

export async function changeBeatStatus(
  id: number,
  status: "draft" | "available" | "sold" | "archived",
): Promise<void> {
  const rows = await db
    .select({
      id: beatsTable.id,
      status: beatsTable.status,
      coverPath: beatsTable.coverPath,
      previewPath: beatsTable.previewPath,
    })
    .from(beatsTable)
    .where(eq(beatsTable.id, id))
    .limit(1);

  if (rows.length === 0) throw new AdminDataError("El beat no existe.");
  const current = rows[0];

  if (current.status === "sold" && status !== "sold") {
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
  }

  const now = new Date();
  await db
    .update(beatsTable)
    .set({
      status,
      publishedAt: status === "available" ? now : undefined,
    })
    .where(eq(beatsTable.id, id));
}

export async function deleteBeat(id: number): Promise<void> {
  const rows = await db
    .select({ status: beatsTable.status })
    .from(beatsTable)
    .where(eq(beatsTable.id, id))
    .limit(1);
  if (rows.length === 0) throw new AdminDataError("El beat no existe.");
  if (rows[0].status !== "draft") {
    throw new AdminDataError(
      "Solo puedes eliminar beats en borrador. Archiva los publicados.",
    );
  }
  await db.delete(beatsTable).where(eq(beatsTable.id, id));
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
