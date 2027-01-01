import { randomBytes } from "node:crypto";
import { stat } from "node:fs/promises";
import { and, eq, isNull, ne } from "drizzle-orm";
import type { RowDataPacket } from "mysql2";
import { db, pool } from "../db/client";
import { beats, orders } from "../db/schema";
import { hasGumroadSync } from "../db/payment-columns";
import { resolvePrivateMedia, resolvePublicMedia } from "../storage";
import { resolve } from "node:path";
import { paymentTestProduct, paymentTestSlug, PRICE_CENTS, purchaseEnabled, requiredEnv, syncConfigured } from "../payments/config";
import {
  checkProduct, checkoutUrl, enableProduct, findProductByLink, gumroad,
  GumroadError, saveProduct, validateProduct, verifySeller,
} from "../payments/gumroad";
import { AdminDataError } from "./errors";

type Beat = typeof beats.$inferSelect;
type Sync = NonNullable<Beat["gumroadSync"]>;

export function pendingSync(previous?: Sync | null): Sync {
  return { key: previous?.key ?? "bitx-" + randomBytes(12).toString("hex"), link: previous?.link, state: "pending" };
}

// Serialize admin changes per beat without holding a row lock during network I/O.
export async function withBeatLock<T>(id: number, work: () => Promise<T>) {
  const connection = await pool.getConnection();
  const lock = "bitx-admin-beat-" + id;
  try {
    const [rows] = await connection.query<(RowDataPacket & { acquired: number })[]>(
      "SELECT GET_LOCK(?, 3) AS acquired", [lock],
    );
    if (rows[0]?.acquired !== 1) throw new AdminDataError("Hay otra operación en curso. Vuelve a intentarlo.");
    try {
      return await work();
    } finally {
      await connection.query("DO RELEASE_LOCK(?)", [lock]);
    }
  } finally {
    connection.release();
  }
}

function fields(beat: Beat) {
  const description = (beat.description ?? "").replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;").replaceAll(">", "&gt;").replace(/\r?\n/g, "<br>");
  return {
    name: beat.title,
    description: (description || "Beat exclusivo de BITXMUSIC.") +
      (beat.slug === paymentTestSlug ? "" :
        '<br><br>Cesión exclusiva para una canción y sus versiones. Revisa el contrato en ' +
        new URL("/licencia", requiredEnv("SITE_URL")).href +
        " antes de pagar. Si compras directamente en Gumroad, confirma el contrato desde el enlace que recibirás por correo."),
    tags: [...new Set(beat.tags ?? [])],
  };
}

async function editableBeat(id: number) {
  if (!syncConfigured() || !(await hasGumroadSync()))
    throw new AdminDataError("La sincronización con Gumroad necesita configuración y la migración del catálogo.");
  const [beat] = await db.select().from(beats).where(eq(beats.id, id));
  if (!beat || beat.status === "sold" || beat.soldOrderId)
    throw new AdminDataError("Este beat no se puede sincronizar.");
  if (beat.priceUsdCents !== PRICE_CENTS || !beat.samplesCleared)
    throw new AdminDataError("Gumroad requiere un beat autorizado por USD 60.");
  return beat;
}

async function hasPublicFile(path: string | null) {
  if (!path) return false;
  const file = path.startsWith("/media/")
    ? resolvePublicMedia(path.slice(7))
    : resolve("site-assets", path.replace(/^\//, ""));
  return (await stat(file).catch(() => null))?.isFile() ?? false;
}

async function record(id: number, values: Partial<typeof beats.$inferInsert>) {
  const [row] = await db.update(beats).set(values).where(and(
    eq(beats.id, id), ne(beats.status, "sold"), isNull(beats.soldOrderId),
  ));
  if (!row.affectedRows) throw new AdminDataError("El beat cambió durante la sincronización.");
}

function syncFailure(error: unknown) {
  if (error instanceof GumroadError) {
    if ([401, 403].includes(error.status))
      return "Revisa los permisos de Gumroad, incluido edit_products.";
    return "Gumroad no confirmó la operación (HTTP " + error.status + ").";
  }
  if (error instanceof AdminDataError) return error.message;
  return "No se pudo verificar el producto. Revisa el vendedor, el enlace, el precio y el inventario.";
}

// The key survives a timeout after POST. Never use the editable catalog slug as identity.
export async function syncBeat(id: number, link?: string, publish = false) {
  const beat = await editableBeat(id);
  const sync = pendingSync(beat.gumroadSync);
  if (link && (beat.gumroadProductId || (beat.gumroadSync && !beat.gumroadSync.link)))
    throw new AdminDataError("Este beat ya está vinculado o tiene una sincronización pendiente.");
  if (publish && !purchaseEnabled(beat.slug))
    throw new AdminDataError("El checkout está desactivado para este beat. Revisa el modo de prueba.");
  if (publish) {
    const [order] = await db.select({ id: orders.id }).from(orders).where(eq(orders.beatId, id)).limit(1);
    if (order || !await hasPublicFile(beat.coverPath) || !await hasPublicFile(beat.previewPath) || !beat.privatePackagePath ||
        !(await stat(resolvePrivateMedia(beat.privatePackagePath)).catch(() => null))?.isFile())
      throw new AdminDataError("Para publicar necesitas portada, preview, ZIP privado, licencia y un beat sin pedidos.");
  }
  link ??= beat.gumroadSync?.link;
  if (link && !beat.gumroadProductId) sync.link = link;
  await record(id, { gumroadSync: sync });
  let enabling: string | undefined;
  try {
    await verifySeller();
    let remote;
    if (beat.gumroadProductId && beat.gumroadCheckoutUrl) {
      remote = await validateProduct(beat.gumroadProductId, beat.gumroadCheckoutUrl, false);
    } else {
      if (link) {
        try {
          checkoutUrl(link);
        } catch {
          throw new AdminDataError("Usa el enlace base del producto de Gumroad.");
        }
      }
      remote = await findProductByLink(link || "https://gumroad.com/l/" + sync.key, link ? undefined : beat.title);
      if (remote === "same-name") {
        sync.link = "";
        throw new AdminDataError("Ya existe un producto con este título. Vincúlalo por su enlace o cambia el título.");
      }
      if (link && !remote) throw new AdminDataError("El enlace no corresponde a un producto de esta cuenta.");
      if (!remote) remote = await saveProduct(fields(beat), undefined, sync.key);
      checkProduct(remote, remote.id, link ?? remote.short_url, false);
      const [owner] = await db.select({ id: beats.id }).from(beats)
        .where(eq(beats.gumroadProductId, remote.id)).limit(1);
      if (owner && owner.id !== id)
        throw new AdminDataError("Este producto de Gumroad ya está vinculado a otro beat.");
      if (remote.published && (beat.status !== "available" || !purchaseEnabled(beat.slug)))
        throw new AdminDataError("Vincula un producto en borrador o despublicado.");
      if (remote.id === paymentTestProduct && beat.slug !== paymentTestSlug)
        throw new AdminDataError("El producto de prueba está reservado para fimiyn.");
      await record(id, { gumroadProductId: remote.id, gumroadCheckoutUrl: remote.short_url, gumroadSync: { ...sync, link: undefined } });
      delete sync.link;
    }
    if (beat.slug === paymentTestSlug && remote.id !== paymentTestProduct)
      throw new AdminDataError("La ficha de prueba solo admite el producto fimiyn.");
    if (beat.status !== "available" && remote.published) await gumroad.disableProduct(remote.id);
    await saveProduct(fields(beat), remote.id);
    const current = await validateProduct(remote.id, remote.short_url, false);
    if (publish && !current.published) {
      enabling = remote.id;
      await enableProduct(remote.id);
      await validateProduct(remote.id, remote.short_url, true);
    }
    await record(id, {
      gumroadSync: { ...sync, state: "synced" },
      ...(publish ? { status: "available", publishedAt: new Date() } : {}),
    });
  } catch (error) {
    let message = syncFailure(error);
    if ((error as { cause?: { code?: string } }).cause?.code === "ER_DUP_ENTRY")
      message = "Este producto de Gumroad ya está vinculado a otro beat.";
    if (enabling) {
      await gumroad.disableProduct(enabling).catch(() => {
        message = "La publicación no se confirmó. Revisa el estado de la oferta en Gumroad.";
      });
    }
    await record(id, { gumroadSync: { ...sync, state: "error", error: message } });
    throw new AdminDataError(message);
  }
}

export async function adminSyncStatus(id: number) {
  if (!(await hasGumroadSync())) return null;
  const [row] = await db.select({
    productId: beats.gumroadProductId,
    url: beats.gumroadCheckoutUrl,
    sync: beats.gumroadSync,
  }).from(beats).where(eq(beats.id, id));
  return row;
}
