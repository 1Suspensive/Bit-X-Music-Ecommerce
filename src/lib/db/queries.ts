import { eq } from "drizzle-orm";
import { db } from "./client";
import { beats as beatsTable, genres as genresTable } from "./schema";
import { beats as fallbackBeats, type Beat } from "../../data/beats";

export async function getCatalogBeats(): Promise<Beat[]> {
  try {
    const rows = await db
      .select({
        slug: beatsTable.slug,
        title: beatsTable.title,
        genre: genresTable.name,
        bpm: beatsTable.bpm,
        musicalKey: beatsTable.musicalKey,
        mood: beatsTable.mood,
        priceUsdCents: beatsTable.priceUsdCents,
        status: beatsTable.status,
        coverPath: beatsTable.coverPath,
        previewPath: beatsTable.previewPath,
        description: beatsTable.description,
      })
      .from(beatsTable)
      .innerJoin(genresTable, eq(beatsTable.genreId, genresTable.id))
      .orderBy(beatsTable.id);

    if (rows.length === 0) return fallbackBeats;

    return rows.map((row) => ({
      slug: row.slug,
      title: row.title,
      genre: row.genre as Beat["genre"],
      bpm: row.bpm,
      musicalKey: row.musicalKey,
      mood: row.mood ?? "",
      price: Math.round(row.priceUsdCents / 100),
      status: row.status,
      cover: row.coverPath ?? "",
      preview: row.previewPath ?? "",
      description: row.description ?? "",
      durationSeconds: 0,
    }));
  } catch (error) {
    console.warn(
      "[db] MySQL no disponible, usando datos de respaldo del catálogo.",
      error,
    );
    return fallbackBeats;
  }
}

export async function getCatalogBeatBySlug(
  slug: string,
): Promise<Beat | undefined> {
  const catalogBeats = await getCatalogBeats();
  return catalogBeats.find((beat) => beat.slug === slug);
}
