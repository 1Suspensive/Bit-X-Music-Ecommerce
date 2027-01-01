import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { db } from "./client";
import {
  beats as beatsTable,
  genres as genresTable,
} from "./schema";
import { beats as fallbackBeats } from "../../data/beats";
import type { Beat, BeatStatus, Genre } from "../../data/beats";
import type { BeatStatusFilter } from "../admin/validation";
import { hasCatalogPaymentColumns, hasGumroadSync } from "./payment-columns";

// Keep custom genre colors and adapt the two original catalog defaults.
export function genreAccent(color: string | null): string {
  if (color?.toUpperCase() === "#EC4899") return "#414545";
  if (!color || color.toUpperCase() === "#8B5CF6") return "#BD77F7";
  return color;
}

function normalizeGenre(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "");
}

type BeatRow = {
  id: number;
  slug: string;
  title: string;
  genre: string;
  genreSlug: string;
  bpm: number;
  musicalKey: string;
  mood: string | null;
  tags: unknown;
  priceUsdCents: number;
  status: string;
  coverPath: string | null;
  previewPath: string | null;
  waveformPath: string | null;
  privateWavPath: string | null;
  privatePackagePath: string | null;
  description: string | null;
  accentColor: string | null;
  samplesCleared: boolean;
  gumroadProductId: string | null;
  gumroadCheckoutUrl: string | null;
  gumroadSync: (typeof beatsTable.$inferSelect)["gumroadSync"];
  soldOrderId: number | null;
};

function mapRow(row: BeatRow): Beat {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    genre: row.genre,
    genreSlug: row.genreSlug,
    bpm: row.bpm,
    musicalKey: row.musicalKey,
    mood: row.mood ?? "",
    tags: Array.isArray(row.tags) ? (row.tags as string[]) : [],
    price: row.priceUsdCents / 100,
    status: row.status as BeatStatus,
    cover: row.coverPath ?? "",
    // The source file is private. Keep older catalog entries on the public excerpt.
    preview: row.previewPath === "/previews/beat-trap-04.mp3"
      ? "/previews/beat-trap-04-preview.mp3"
      : row.previewPath ?? "",
    waveform: row.waveformPath ?? "",
    privateWav: row.privateWavPath ?? "",
    privatePackage: row.privatePackagePath ?? "",
    description: row.description ?? "",
    durationSeconds: 0,
    accentColor: genreAccent(row.accentColor),
    samplesCleared: row.samplesCleared,
    checkoutConfigured: Boolean(row.gumroadProductId && row.gumroadCheckoutUrl &&
      row.samplesCleared && row.privatePackagePath && row.soldOrderId === null && row.priceUsdCents === 6000 &&
      (!row.gumroadSync || row.gumroadSync.state === "synced")),
  };
}

const beatSelection = {
  id: beatsTable.id,
  slug: beatsTable.slug,
  title: beatsTable.title,
  genre: genresTable.name,
  genreSlug: genresTable.slug,
  bpm: beatsTable.bpm,
  musicalKey: beatsTable.musicalKey,
  mood: beatsTable.mood,
  tags: beatsTable.tags,
  priceUsdCents: beatsTable.priceUsdCents,
  status: beatsTable.status,
  coverPath: beatsTable.coverPath,
  previewPath: beatsTable.previewPath,
  waveformPath: beatsTable.waveformPath,
  privateWavPath: beatsTable.privateWavPath,
  privatePackagePath: beatsTable.privatePackagePath,
  description: beatsTable.description,
  accentColor: genresTable.accentColor,
  samplesCleared: beatsTable.samplesCleared,
};

async function beatSelectionForDatabase() {
  const ready = await hasCatalogPaymentColumns();
  return {
    ...beatSelection,
    gumroadProductId: ready ? beatsTable.gumroadProductId : sql<null>`null`,
    gumroadCheckoutUrl: ready ? beatsTable.gumroadCheckoutUrl : sql<null>`null`,
    gumroadSync: await hasGumroadSync() ? beatsTable.gumroadSync : sql<null>`null`,
    soldOrderId: ready ? beatsTable.soldOrderId : sql<null>`null`,
  };
}

export async function getAllBeats(): Promise<Beat[]> {
  try {
    const rows = await db
      .select(await beatSelectionForDatabase())
      .from(beatsTable)
      .innerJoin(genresTable, eq(beatsTable.genreId, genresTable.id))
      .orderBy(asc(beatsTable.id));

    return rows.map(mapRow);
  } catch (error) {
    console.warn(
      "[db] MySQL no disponible, usando datos de respaldo del catálogo.",
      error,
    );
    return fallbackBeats;
  }
}

export async function getCatalogBeats(): Promise<Beat[]> {
  try {
    const rows = await db
      .select(await beatSelectionForDatabase())
      .from(beatsTable)
      .innerJoin(genresTable, eq(beatsTable.genreId, genresTable.id))
      .where(inArray(beatsTable.status, ["available", "sold"]))
      .orderBy(asc(beatsTable.id));

    return rows.map(mapRow);
  } catch (error) {
    console.warn(
      "[db] MySQL no disponible, usando datos de respaldo del catálogo.",
      error,
    );
    return fallbackBeats.filter(
      (beat) => beat.status === "available" || beat.status === "sold",
    );
  }
}

export async function getSoldBeats(): Promise<Beat[]> {
  try {
    const rows = await db
      .select(await beatSelectionForDatabase())
      .from(beatsTable)
      .innerJoin(genresTable, eq(beatsTable.genreId, genresTable.id))
      .where(eq(beatsTable.status, "sold"))
      .orderBy(asc(beatsTable.id));
    return rows.map(mapRow);
  } catch {
    return [];
  }
}

export async function getBeatBySlug(
  slug: string,
  includeHidden = false,
): Promise<Beat | null> {
  try {
    const rows = await db
      .select(await beatSelectionForDatabase())
      .from(beatsTable)
      .innerJoin(genresTable, eq(beatsTable.genreId, genresTable.id))
      .where(
        includeHidden
          ? eq(beatsTable.slug, slug)
          : and(
              eq(beatsTable.slug, slug),
              inArray(beatsTable.status, ["available", "sold"]),
            ),
      )
      .limit(1);
    if (rows.length === 0) return null;
    return mapRow(rows[0]);
  } catch {
    return (
      fallbackBeats.find((beat) => beat.slug === slug) ?? null
    );
  }
}

export async function getGenres(): Promise<Genre[]> {
  try {
    const rows = await db
      .select({
        id: genresTable.id,
        slug: genresTable.slug,
        name: genresTable.name,
        description: genresTable.description,
        accentColor: genresTable.accentColor,
      })
      .from(genresTable)
      .orderBy(asc(genresTable.sortOrder), asc(genresTable.name));

    return rows.map((row) => ({
      id: row.id,
      slug: row.slug,
      name: row.name,
      description: row.description ?? "",
      accentColor: genreAccent(row.accentColor),
    }));
  } catch {
    return [
      { id: 1, slug: "reggaeton", name: "Reggaetón", description: "", accentColor: "#414545" },
      { id: 2, slug: "trap", name: "Trap", description: "", accentColor: "#BD77F7" },
    ];
  }
}

export async function getGenreBySlug(slug: string): Promise<Genre | null> {
  const genres = await getGenres();
  return genres.find((genre) => genre.slug === normalizeGenre(slug)) ?? null;
}

export async function getBeatById(id: number): Promise<Beat | null> {
  try {
    const rows = await db
      .select(await beatSelectionForDatabase())
      .from(beatsTable)
      .innerJoin(genresTable, eq(beatsTable.genreId, genresTable.id))
      .where(eq(beatsTable.id, id))
      .limit(1);
    if (rows.length === 0) return null;
    return mapRow(rows[0]);
  } catch {
    return null;
  }
}

export async function getBeatsByStatus(
  status: BeatStatusFilter,
): Promise<Beat[]> {
  const beats = await getAllBeats();
  if (status === "all") return beats;
  return beats.filter((beat) => beat.status === status);
}

export async function countBeatsByGenre(genreId: number): Promise<number> {
  try {
    const [row] = await db
      .select({ count: sql<number>`count(*)` })
      .from(beatsTable)
      .where(
        and(
          eq(beatsTable.genreId, genreId),
          inArray(beatsTable.status, ["available", "sold"]),
        ),
      );
    return Number(row?.count ?? 0);
  } catch {
    return 0;
  }
}
