import "dotenv/config";
import { zipSync, strToU8 } from "fflate";
import { and, eq, isNull } from "drizzle-orm";
import { copyFile, mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { pathToFileURL } from "node:url";
import { db, pool } from "../src/lib/db/client";
import { beats, genres } from "../src/lib/db/schema";
import { resolvePrivateMedia, resolvePublicMedia } from "../src/lib/storage";
import {
  paymentTestSlug as slug,
  paymentTestPackage,
  SITE_ORIGIN,
} from "../src/lib/payments/config";

function shortBeat() {
  const rate = 22_050;
  const samples = rate * 4;
  const audio = Buffer.alloc(44 + samples * 2);
  audio.write("RIFF");
  audio.writeUInt32LE(audio.length - 8, 4);
  audio.write("WAVEfmt ", 8);
  audio.writeUInt32LE(16, 16);
  audio.writeUInt16LE(1, 20);
  audio.writeUInt16LE(1, 22);
  audio.writeUInt32LE(rate, 24);
  audio.writeUInt32LE(rate * 2, 28);
  audio.writeUInt16LE(2, 32);
  audio.writeUInt16LE(16, 34);
  audio.write("data", 36);
  audio.writeUInt32LE(samples * 2, 40);
  let noiseState = 917;
  for (let index = 0; index < samples; index += 1) {
    const t = index / rate;
    const beat = t % 0.5;
    const hat = t % 0.25;
    const note = [55, 65.41, 49, 58.27][Math.floor(t) % 4];
    noiseState = (Math.imul(1664525, noiseState) + 1013904223) >>> 0;
    const noise = (2 * noiseState) / 2 ** 32 - 1;
    const wave =
      0.51 *
        Math.sin(2 * Math.PI * (48 * beat + 2 * (1 - Math.exp(-35 * beat)))) *
        Math.exp(-14 * beat) +
      0.2 * Math.sin(2 * Math.PI * note * t) * Math.exp(-4 * beat) +
      0.11 * noise * Math.exp(-68 * hat);
    audio.writeInt16LE(
      Math.round(32767 * wave * Math.min(1, (4 - t) * 20)),
      44 + index * 2,
    );
  }
  return audio;
}

export async function seedPaymentTest(official = false) {
  const url = new URL(process.env.DATABASE_URL ?? "");
  const local =
    ["localhost", "127.0.0.1"].includes(url.hostname) &&
    url.pathname === "/bitx_phase4_test" &&
    process.env.BITX_PAYMENT_FIXTURE === "true";
  const allowedOfficial =
    official &&
    SITE_ORIGIN() === "https://bitxmusic.com" &&
    process.env.PAYMENTS_TEST_ONLY === "true";
  if ((!official && !local) || (official && !allowedOfficial)) {
    throw new Error(
      "La fixture requiere el perfil local o el modo de prueba del dominio oficial.",
    );
  }

  const previewPath = "payment-test/bitx-beat-prueba-gumroad.wav";
  const coverPath = "payment-test/cover.webp";
  const packagePath = paymentTestPackage;
  const preview = resolvePublicMedia(previewPath);
  const archive = resolvePrivateMedia(packagePath);
  const wav = shortBeat();
  const [existing] = await db.select().from(beats).where(eq(beats.slug, slug));
  if (existing?.soldOrderId || existing?.status === "sold") {
    throw new Error(
      "El beat ya tiene una compra y sus archivos deben conservarse.",
    );
  }
  await mkdir(dirname(preview), { recursive: true });
  await mkdir(dirname(archive), { recursive: true });
  await writeFile(preview, wav);
  await copyFile(
    new URL("../site-assets/covers/beat-trap-01.webp", import.meta.url),
    resolvePublicMedia(coverPath),
  );
  await writeFile(
    archive,
    zipSync({
      "beat-prueba.wav": wav,
      "LEEME.txt": strToU8(
        "Audio sintético de BITXMUSIC para pruebas de checkout y entrega.",
      ),
    }),
  );

  await db
    .insert(genres)
    .values({ name: "Trap", slug: "trap" })
    .onDuplicateKeyUpdate({ set: { slug: "trap" } });
  const [genre] = await db
    .select({ id: genres.id })
    .from(genres)
    .where(eq(genres.slug, "trap"));
  if (!existing) {
    await db.insert(beats).values({
      slug,
      title: "BITX — Beat de prueba",
      genreId: genre.id,
      bpm: 120,
      musicalKey: "A menor",
      description:
        "Audio sintético de cuatro segundos para validar la integración de Gumroad.",
      priceUsdCents: 6000,
      status: "available",
      previewPath: "/media/" + previewPath,
      coverPath: "/media/" + coverPath,
      privatePackagePath: packagePath,
      samplesCleared: true,
      createdAt: new Date(),
      publishedAt: new Date(),
    });
  } else {
    await db
      .update(beats)
      .set({
        previewPath: "/media/" + previewPath,
        coverPath: "/media/" + coverPath,
        privatePackagePath: packagePath,
      })
      .where(and(eq(beats.id, existing.id), isNull(beats.soldOrderId)));
  }
  console.log("Beat de prueba disponible en /beats/trap/" + slug);
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  try {
    await seedPaymentTest();
  } finally {
    await pool.end();
  }
}
