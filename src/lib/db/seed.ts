import "dotenv/config";
import { db } from "./client";
import {
  beats as beatsTable,
  downloadGrants,
  downloadLogs,
  genres as genresTable,
  orders,
} from "./schema";
import { beats as seedBeats } from "../../data/beats";

async function main() {
  console.log("Limpiando tablas dependientes...");
  await db.delete(downloadLogs);
  await db.delete(downloadGrants);
  await db.delete(orders);
  await db.delete(beatsTable);
  await db.delete(genresTable);

  console.log("Insertando géneros...");
  await db.insert(genresTable).values([
    {
      slug: "reggaeton",
      name: "Reggaetón",
      description: "Beats de reggaetón con groove urbano y percusión marcada.",
      accentColor: "#EC4899",
      sortOrder: 1,
    },
    {
      slug: "trap",
      name: "Trap",
      description: "Beats de trap con 808 profundos y hi-hats rápidos.",
      accentColor: "#8B5CF6",
      sortOrder: 2,
    },
  ]);

  const genreRows = await db
    .select({ id: genresTable.id, slug: genresTable.slug })
    .from(genresTable);
  const normalizeGenre = (value: string) =>
    value
      .toLowerCase()
      .normalize("NFD")
      .replace(/\p{Diacritic}/gu, "");
  const genreIdBySlug = new Map(genreRows.map((row) => [row.slug, row.id]));

  console.log("Insertando beats...");
  await db.insert(beatsTable).values(
    seedBeats.map((beat) => ({
      slug: beat.slug,
      title: beat.title,
      genreId: genreIdBySlug.get(normalizeGenre(beat.genre))!,
      bpm: beat.bpm,
      musicalKey: beat.musicalKey,
      mood: beat.mood,
      tags: [normalizeGenre(beat.genre), beat.mood.toLowerCase()],
      description: beat.description,
      priceUsdCents: beat.price * 100,
      status: beat.status,
      coverPath: beat.cover,
      previewPath: beat.preview,
      samplesCleared: true,
      createdAt: new Date(),
      publishedAt: new Date(),
    })),
  );

  console.log(
    `Seed completado: ${seedBeats.length} beats y ${genreRows.length} géneros.`,
  );
}

main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error("Seed falló:", error);
    process.exit(1);
  });
