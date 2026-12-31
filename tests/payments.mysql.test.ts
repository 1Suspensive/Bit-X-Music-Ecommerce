import type { APIContext, AstroCookies } from "astro";
import { and, eq } from "drizzle-orm";
import { copyFile, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { migrate } from "drizzle-orm/mysql2/migrator";
import mysql from "mysql2/promise";
import { zipSync, strToU8 } from "fflate";
import {
  beats,
  buyerTokens,
  downloadGrants,
  genres,
  orderJobs,
  orders,
  paymentEvents,
} from "../src/lib/db/schema";
import {
  hash,
  token,
  paymentTestPackage,
  paymentTestProduct,
  paymentTestSlug,
} from "../src/lib/payments/config";

import { contractHash, contractText, englishContractHash, englishContractSnapshot } from "../src/lib/payments/contract";

const database = process.env.BITX_TEST_MYSQL_URL;
const suffix = token().slice(0, 12).toLowerCase().replace(/[_-]/g, "a");
const seller = "test-seller";
const product = "test-product-" + suffix;
const productUrl = "https://bitxmusic.gumroad.com/l/test-" + suffix;
const origin = "https://staging.example.com";
const webhookKey = token();
const id = "sale-" + suffix;
const sale = {
  id,
  seller_id: seller,
  product_id: product,
  price: 6000,
  currency: "usd",
  quantity: 1,
  email: "buyer@example.test",
  order_id: 412,
  full_name: "Mónica Muñoz",
  created_at: new Date().toISOString(),
  refunded: false,
  disputed: false,
  dispute_won: false,
  chargedback: false,
};

describe.skipIf(!database)("Fase 4 en MySQL aislado", () => {
  let directory: string;
  let admin: Awaited<ReturnType<typeof mysql.createConnection>>;
  let testSchema: string | undefined;
  let client: typeof import("../src/lib/db/client");
  let beatId: number;
  let published = true;
  const receiptMessages: string[] = [];
  const receiptHtml: string[] = [];
  const money = new Map([[id, sale]]);
  const listed = new Set([id]);

  beforeAll(async () => {
    const dbUrl = new URL(database!);
    if (
      !["127.0.0.1", "localhost"].includes(dbUrl.hostname) ||
      dbUrl.pathname !== "/bitx_phase4_spec"
    ) {
      throw new Error("Usa una base local dedicada llamada bitx_phase4_spec.");
    }
    const schema = "bitx_phase4_spec_" + suffix;
    admin = await mysql.createConnection(database!);
    await admin.query("CREATE DATABASE ?? CHARACTER SET utf8mb4", [schema]);
    testSchema = schema;
    dbUrl.pathname = "/" + schema;
    directory = await mkdtemp(join(tmpdir(), "bitx-phase4-"));
    vi.stubEnv("DATABASE_URL", dbUrl.toString());
    vi.stubEnv("PRIVATE_STORAGE_DIR", directory);
    vi.stubEnv("PUBLIC_STORAGE_DIR", join(directory, "public"));
    vi.stubEnv("PAYMENTS_TEST_ONLY", "false");
    vi.stubEnv("SITE_URL", origin);
    vi.stubEnv("GUMROAD_SELLER_ID", seller);
    vi.stubEnv("GUMROAD_ACCESS_TOKEN", "local-fixture-only");
    vi.stubEnv("GUMROAD_WEBHOOK_PATH_SECRET", webhookKey);
    vi.stubEnv("MAIL_PROVIDER", "resend");
    vi.stubEnv("MAIL_FROM", "compras@example.test");
    vi.stubEnv("RESEND_API_KEY", "local-fixture-only");
    vi.stubEnv("SESSION_SECRET", "local-test-secret-for-downloads-only");
    vi.stubEnv("PAYMENTS_ENABLED", "true");
    vi.stubGlobal(
      "fetch",
      vi.fn(async (endpoint: URL | string, init?: RequestInit) => {
        const url = new URL(endpoint);
        if (url.hostname === "api.resend.com") {
          const message = JSON.parse(String(init?.body));
          receiptMessages.push(message.text);
          receiptHtml.push(message.html);
          return Response.json({ id: "fake-message-id" });
        }
        if (url.hostname !== "api.gumroad.com")
          throw new Error("Destino externo inesperado.");
        const route = url.pathname.slice(4);
        if (route === "sales")
          return Response.json({
            success: true,
            sales: [...listed]
              .filter(
                (key) =>
                  !url.searchParams.has("order_id") ||
                  money.get(key)?.order_id ===
                    Number(url.searchParams.get("order_id")),
              )
              .map((id) => ({ id, product_id: product })),
          });
        if (route.startsWith("sales/")) {
          const found = money.get(decodeURIComponent(route.slice(6)));
          return Response.json(
            found ? { success: true, sale: found } : { success: false },
          );
        }
        if (
          [product, product + "-en"].some(key => route === "products/" + key + "/disable") &&
          init?.method === "PUT"
        ) {
          published = false;
          return Response.json({ success: true });
        }
        if (route === "products/" + product || route === "products/" + product + "-en")
          return Response.json({
            success: true,
            product: {
              id: route.slice("products/".length),
              short_url: route.endsWith("-en") ? productUrl + "-en" : productUrl,
              price: 6000,
              currency: "usd",
              max_purchase_count: 1,
              customizable_price: false,
              sales_count: 0,
              published: route.endsWith("-en") || published,
            },
          });
        throw new Error("Ruta de fixture inesperada.");
      }),
    );
    client = await import("../src/lib/db/client");
    await migrate(client.db, { migrationsFolder: "drizzle" });
    await writeFile(
      join(directory, "source.zip"),
      zipSync({ "beat.wav": strToU8("test-audio") }),
    );
    await client.db
      .insert(genres)
      .values({ slug: "fixture-" + suffix, name: "Fixture" });
    const [genre] = await client.db
      .select()
      .from(genres)
      .where(eq(genres.slug, "fixture-" + suffix));
    const [insert] = await client.db.insert(beats).values({
      slug: "fixture-" + suffix,
      title: "Beat de prueba",
      genreId: genre.id,
      bpm: 120,
      musicalKey: "A menor",
      status: "available",
      priceUsdCents: 6000,
      privatePackagePath: "source.zip",
      gumroadProductId: product,
      gumroadCheckoutUrl: productUrl,
      createdAt: new Date(),
      samplesCleared: true,
    });
    beatId = insert.insertId;
  }, 30_000);

  afterAll(async () => {
    await client?.pool.end();
    if (testSchema) await admin.query("DROP DATABASE ??", [testSchema]);
    await admin?.end();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    if (directory) await rm(directory, { recursive: true, force: true });
  });

  it("synchronizes one draft across lost responses, edits, publishing and withdrawal", async () => {
    const { createBeat, changeBeatStatus, updateBeat } = await import("../src/lib/admin/mutations");
    const { syncBeat, withBeatLock } = await import("../src/lib/admin/gumroad-sync");
    const { POST: checkout } = await import("../src/pages/api/checkout");
    const { db } = client;
    const [genre] = await db.select().from(genres).limit(1);
    const input = {
      title: "Ensayo de sincronización", slug: "sync-" + suffix, genreId: genre.id,
      bpm: 110, musicalKey: "C", tags: ["trap"], description: "Prueba", price: 6000,
    };
    const form = new FormData();
    form.append("coverFile", new File([new Uint8Array([0x89, 80, 78, 71, 13, 10, 26, 10])], "cover.png"));
    form.append("previewFile", new File(["ID3"], "preview.mp3"));
    form.append("packageFile", new File([zipSync({ "beat.wav": strToU8("synthetic") })], "test.zip"));
    const original = globalThis.fetch;
    const remote = {
      id: "sync-product", short_url: "", name: "", description: "", tags: [] as string[],
      currency: "usd", price: 6000, max_purchase_count: 1, sales_count: 0,
      customizable_price: false, published: false,
    };
    let creates = 0;
    let owner = seller;
    const mock = vi.fn(async (endpoint: URL | string, init?: RequestInit) => {
      const path = new URL(endpoint).pathname;
      if (path === "/v2/user") return Response.json({ success: true, user: { user_id: owner } });
      if (path === "/v2/products" && init?.method === "GET")
        return Response.json({ success: true, products: creates ? [remote] : [] });
      if (path === "/v2/products" && init?.method === "POST") {
        const payload = JSON.parse(String(init.body));
        expect(payload).toMatchObject({ draft: true, published: false, price: 6000, max_purchase_count: 1 });
        expect(JSON.stringify(payload)).toContain(origin + "/recuperar-pedido");
        expect(JSON.stringify(payload)).not.toContain(".zip");
        creates++;
        remote.short_url = "https://bitxmusic.gumroad.com/l/" + payload.custom_permalink;
        throw new Error("Respuesta perdida después de la creación");
      }
      if (path === "/v2/products/" + remote.id && init?.method === "PUT") {
        const change = JSON.parse(String(init.body));
        expect(Object.keys(change).sort()).toEqual(["description", "name", "tags"]);
        Object.assign(remote, change);
      }
      if (path === "/v2/products/" + remote.id + "/enable") remote.published = true;
      if (path === "/v2/products/" + remote.id + "/disable") remote.published = false;
      if (!path.startsWith("/v2/products/" + remote.id)) throw new Error("Ruta inesperada");
      return Response.json({ success: true, product: remote });
    });
    vi.stubGlobal("fetch", mock);
    try {
      const id = await createBeat(input, form);
      const row = async () => (await db.select().from(beats).where(eq(beats.id, id)))[0];
      expect((await row()).gumroadSync?.state).toBe("error");
      await withBeatLock(id, () => syncBeat(id));
      expect(await row()).toMatchObject({ gumroadProductId: remote.id, status: "draft", gumroadSync: { state: "synced" } });
      expect(creates).toBe(1);
      const other = new FormData();
      other.set("gumroadUrl", remote.short_url);
      const second = await createBeat({ ...input, slug: "other-" + suffix }, other);
      const [duplicate] = await db.select().from(beats).where(eq(beats.id, second));
      expect(duplicate.gumroadProductId).toBeNull();
      expect(duplicate.gumroadSync?.error).toContain("otro beat");
      await db.delete(beats).where(eq(beats.id, second));
      const edited = { ...input, title: "Ensayo editado", slug: "edited-" + suffix, tags: ["trap", "hip-hop"] };
      await updateBeat(id, edited, new FormData());
      expect(remote).toMatchObject({ name: edited.title, tags: edited.tags, published: false });
      expect((await row()).gumroadCheckoutUrl).toBe(remote.short_url);
      await expect(updateBeat(id, { ...edited, price: 100 }, new FormData())).rejects.toThrow();
      owner = "different-seller";
      await expect(changeBeatStatus(id, "available")).rejects.toThrow();
      expect(remote.published).toBe(false);
      owner = seller;
      vi.stubEnv("PAYMENTS_TEST_ONLY", "true");
      await expect(changeBeatStatus(id, "available")).rejects.toThrow();
      vi.stubEnv("PAYMENTS_TEST_ONLY", "false");
      await changeBeatStatus(id, "available");
      expect(remote.published).toBe(true);
      const target = new URL("/api/checkout", origin);
      const response = await checkout({
        request: new Request(target, { method: "POST", body: new URLSearchParams({ beat: edited.slug, name: sale.full_name, email: sale.email, agreement: contractHash }) }),
        url: target, clientAddress: "127.0.0.22",
      } as APIContext);
      expect(new URL(response.headers.get("location")!).searchParams.get("wanted")).toBe("true");
      await changeBeatStatus(id, "archived");
      expect(remote.published).toBe(false);
      expect((await row()).status).toBe("archived");
      expect(creates).toBe(1);
      await db.delete(beats).where(eq(beats.id, id));
    } finally {
      vi.stubGlobal("fetch", original);
    }
  });

  it("redirects, processes notices idempotently, and revokes verified downloads", async () => {
    const { POST: checkout, GET: status } = await import("../src/pages/api/checkout");
    const { getSalesStats, getCatalogStats } = await import("../src/lib/db/stats");
    const { getCatalogBeats, getBeatsByStatus } = await import("../src/lib/db/queries");
    const { POST: webhook } =
      await import("../src/pages/api/webhooks/payments/[key]/[event]");
    const { GET: download } =
      await import("../src/pages/api/download/[token]/[file]");
    const { applyVerifiedSale } = await import("../src/lib/payments/orders");
    const { runPaymentWorker } = await import("../src/lib/payments/worker");
    const {
      buyerEmail,
      buyerOrder,
      consumeRecovery,
      issueGrant,
      requestRecovery,
    } = await import("../src/lib/payments/access");
    const { db } = client;
    const checkoutTarget = new URL("/api/checkout", origin);
    const checkDelivery = async () => {
      const url = new URL(checkoutTarget);
      url.searchParams.set("beat", "fixture-" + suffix);
      const result = await status({ url } as APIContext);
      expect(result.headers.get("cache-control")).toContain("no-store");
      return result.json();
    };
    expect(await checkDelivery()).toEqual({ ready: false });
    const unsigned = await checkout({
      request: new Request(checkoutTarget, {
        method: "POST",
        body: new URLSearchParams({ beat: "fixture-" + suffix, name: sale.full_name, email: sale.email }),
      }),
      url: checkoutTarget,
      clientAddress: "127.0.0.8",
    } as APIContext);
    expect(unsigned.status).toBe(400);
    const response = await checkout({
      request: new Request(checkoutTarget, {
        method: "POST",
        body: new URLSearchParams({ beat: "fixture-" + suffix, name: sale.full_name, email: sale.email, agreement: contractHash }),
      }),
      url: checkoutTarget,
      clientAddress: "127.0.0.8",
    } as APIContext);
    expect(response.status).toBe(303);
    const destination = new URL(response.headers.get("location")!);
    expect(destination.searchParams.get("email")).toBe(sale.email);
    expect(destination.searchParams.get("full_name")).toBe(sale.full_name);
    expect(destination.searchParams.get("wanted")).toBe("true");
    sale.created_at = new Date().toISOString();

    function ping(
      event: string,
      reference: string,
      key = webhookKey,
      test = false,
    ) {
      return webhook({
        request: new Request(origin + "/api/webhooks", {
          method: "POST",
          body: new URLSearchParams({
            sale_id: reference,
            ...(test ? { test: "true" } : {}),
          }),
        }),
        params: { event, key },
      } as unknown as APIContext);
    }

    expect((await ping("sale", id, "wrong-key")).status).toBe(404);
    expect(
      (await ping("sale", "synthetic-" + suffix, webhookKey, true)).status,
    ).toBe(204);
    expect((await ping("sale", id)).status).toBe(204);
    expect((await ping("sale", id)).status).toBe(204);
    expect(
      await db.select().from(orders).where(eq(orders.beatId, beatId)),
    ).toHaveLength(0);
    await runPaymentWorker();
    const [order] = await db
      .select()
      .from(orders)
      .where(eq(orders.beatId, beatId));
    expect(order).toMatchObject({ status: "paid", packagePath: "source.zip" });
    expect(order.licensePdfPath).toMatch(/\.pdf$/);
    expect(order.licenseTerms).toContain(contractText);
    expect(order.licenseTerms).toContain("Aceptación del comprador");
    expect(await checkDelivery()).toEqual({ ready: true });
    expect(await getSalesStats()).toMatchObject({ paidOrders: 1, grossCents: 6000, last30Orders: 1 });
    expect(await getCatalogStats()).toMatchObject({ soldValueCents: 6000, availableValueCents: 0 });
    expect(await getBeatsByStatus("sold")).toEqual([expect.objectContaining({ id: beatId })]);
    expect((await getCatalogBeats()).filter((beat) => beat.status === "available")).toHaveLength(0);
    expect((await getCatalogBeats()).find((beat) => beat.id === beatId)?.checkoutConfigured).toBe(false);
    expect(published).toBe(false);
    expect(
      await db.select().from(orderJobs).where(eq(orderJobs.orderId, order.id)),
    ).toHaveLength(3);
    expect(receiptMessages).toHaveLength(1);
    expect(receiptMessages[0]).toContain("caduca en 24 horas");
    expect(receiptHtml[0]).toContain("Acceder a mis archivos");
    expect(receiptHtml[0]).toContain("caduca en 24 horas");
    const initialLink = new URL(receiptMessages[0].match(/https:\/\/\S+/)![0]);
    expect(receiptHtml[0]).toContain(`href="${initialLink.href}"`);
    const [initial] = await db.select().from(buyerTokens)
      .where(eq(buyerTokens.tokenHash, hash(initialLink.searchParams.get("clave")!)));
    expect(initial.expiresAt.getTime() - Date.now()).toBeGreaterThan(86_390_000);
    expect(initial.expiresAt.getTime() - Date.now()).toBeLessThanOrEqual(86_401_000);

    const duplicate = { ...sale, id: "duplicate-" + suffix, order_id: 419 };
    money.set(duplicate.id, duplicate);
    listed.add(duplicate.id);
    await Promise.all([
      applyVerifiedSale({ ...sale, currency: "USD" }),
      applyVerifiedSale({ ...duplicate, currency: "USD" }),
    ]);
    const rows = await db
      .select()
      .from(orders)
      .where(eq(orders.beatId, beatId));
    expect(rows.filter((row) => row.status === "paid")).toHaveLength(1);
    expect(
      rows.find((row) => row.providerReference === duplicate.id),
    ).toMatchObject({
      status: "review",
      reviewReason: "duplicate_charge",
      licensePdfPath: null,
    });

    await requestRecovery(order.buyerEmail);
    const recoveryUrl = new URL(receiptMessages[1].match(/https:\/\/\S+/)![0]);
    const recovery = recoveryUrl.searchParams.get("clave")!;
    let session = "";
    const cookies = {
      set(_name: string, value: string) {
        session = value;
      },
      get() {
        return { value: session };
      },
    } as unknown as AstroCookies;
    const results = await Promise.all([
      consumeRecovery(recovery, cookies, true),
      consumeRecovery(recovery, cookies, true),
    ]);
    expect(results.filter(Boolean)).toHaveLength(1);
    expect(await buyerEmail(cookies)).toBe(order.buyerEmail);
    expect(
      await buyerOrder("another@example.test", order.publicToken),
    ).toBeUndefined();
    expect(await buyerOrder(order.buyerEmail, order.publicToken)).toBeDefined();

    const expired = token();
    await db.insert(buyerTokens).values({
      kind: "link",
      tokenHash: hash(expired),
      email: order.buyerEmail,
      expiresAt: new Date(Date.now() - 60_000),
    });
    expect(await consumeRecovery(expired, cookies, true)).toBe(false);
    const downloadContext = (token: string, file: string, range?: string) =>
      ({
        request: new Request(origin + "/api/download", {
          headers: range ? { Range: range } : {},
        }),
        params: { token, file },
      }) as unknown as APIContext;
    const grant = (await issueGrant(order.id, order.buyerEmail))!;
    expect(await issueGrant(order.id, order.buyerEmail)).toBe(grant);
    const zip = await download(
      downloadContext(grant, "paquete.zip", "bytes=0-3"),
    );
    expect(zip.status).toBe(206);
    expect([...new Uint8Array(await zip.arrayBuffer())]).toEqual([
      0x50, 0x4b, 3, 4,
    ]);
    const pdf = await download(downloadContext(grant, "licencia.pdf"));
    expect(pdf.status).toBe(200);
    const pdfBytes = Buffer.from(await pdf.arrayBuffer());
    expect(pdfBytes.subarray(0, 5).toString()).toBe("%PDF-");
    if (process.env.BITX_TEST_PDF_SAMPLE) {
      await mkdir(dirname(process.env.BITX_TEST_PDF_SAMPLE), {
        recursive: true,
      });
      await copyFile(
        join(directory, order.licensePdfPath!),
        process.env.BITX_TEST_PDF_SAMPLE,
      );
    }

    money.set(id, { ...sale, disputed: true, chargedback: true });
    await ping("dispute", id);
    await runPaymentWorker();
    expect((await download(downloadContext(grant, "paquete.zip"))).status).toBe(
      404,
    );
    money.set(id, { ...sale, disputed: true, dispute_won: true });
    await ping("dispute_won", id);
    await ping("dispute", id);
    await runPaymentWorker();
    const newGrant = (await issueGrant(order.id, order.buyerEmail))!;
    expect(newGrant).toBeTruthy();
    expect((await download(downloadContext(grant, "paquete.zip"))).status).toBe(
      404,
    );

    money.set(id, { ...sale, refunded: true });
    await ping("refund", id);
    await ping("sale", id);
    await runPaymentWorker();
    expect(
      (await download(downloadContext(newGrant, "paquete.zip"))).status,
    ).toBe(404);
    expect(await issueGrant(order.id, order.buyerEmail)).toBeUndefined();
    const [closed] = await db
      .select()
      .from(orders)
      .where(eq(orders.id, order.id));
    expect(closed).toMatchObject({
      status: "refunded",
      licensePdfPath: order.licensePdfPath,
    });
    expect(
      await db
        .select()
        .from(downloadGrants)
        .where(
          and(
            eq(downloadGrants.orderId, order.id),
            eq(downloadGrants.tokenHash, hash(newGrant)),
          ),
        ),
    ).toEqual([expect.objectContaining({ revokedAt: expect.any(Date) })]);
    const notices = await db.select().from(paymentEvents);
    expect(
      notices
        .filter(
          (notice) => (notice.payloadJson as { saleId: string }).saleId === id,
        )
        .every((notice) => notice.processedAt),
    ).toBe(true);
  }, 30_000);

  it("delivers only a verified seller test without selling the beat", async () => {
    const { processTestDeliveries, testStatus } =
      await import("../src/lib/payments/test-delivery");
    const { consumeRecovery, requestRecovery } = await import("../src/lib/payments/access");
    const { GET: download } =
      await import("../src/pages/api/descarga-prueba/[file]");
    const { db } = client;
    vi.stubEnv("PAYMENTS_TEST_ONLY", "true");
    const [fixture] = await db.select().from(beats).where(eq(beats.id, beatId));
    await mkdir(dirname(join(directory, paymentTestPackage)), {
      recursive: true,
    });
    await copyFile(
      join(directory, "source.zip"),
      join(directory, paymentTestPackage),
    );
    const [insert] = await db.insert(beats).values({
      slug: paymentTestSlug,
      title: "Prueba Gumroad",
      genreId: fixture.genreId,
      bpm: 120,
      musicalKey: "A menor",
      status: "available",
      privatePackagePath: paymentTestPackage,
      gumroadProductId: paymentTestProduct,
      createdAt: new Date(),
    });
    const testSale = {
      ...sale,
      id: "test-" + suffix,
      product_id: paymentTestProduct,
      purchaser_id: seller,
      purchase_email: "seller@example.test",
      created_at: new Date().toISOString(),
    };
    money.set(testSale.id, {
      ...testSale,
      refunded: null,
    } as unknown as typeof sale);
    const now = new Date(Math.floor(Date.now() / 1000) * 1000);
    await db.insert(paymentEvents).values(
      ["sample-sale-id", testSale.id, testSale.id].map((saleId) => ({
        provider: "gumroad",
        eventId: token(),
        payloadJson: { event: "sale", saleId, test: true },
        processedAt: now,
        receivedAt: now,
        nextAttemptAt: now,
      })),
    );
    const before = receiptMessages.length;
    await processTestDeliveries(seller);
    await processTestDeliveries(seller);
    expect(receiptMessages.length).toBe(before + 1);
    expect(await testStatus()).toMatchObject({ orders: 0, paid: false });
    const { deliveryReady } = await import("../src/lib/payments/checkout-status");
    expect(await deliveryReady(paymentTestSlug, now.getTime() - 1)).toBe(true);
    expect(await deliveryReady(paymentTestSlug, now.getTime() + 1)).toBe(false);
    const [beat] = await db
      .select()
      .from(beats)
      .where(eq(beats.id, insert.insertId));
    expect(beat).toMatchObject({ status: "available", soldOrderId: null });
    const url = new URL(receiptMessages[before].match(/https:\/\/\S+/)![0]);
    let session: string | undefined;
    const cookies = {
      set(_name: string, value: string) {
        session = value;
      },
      get() {
        return { value: session };
      },
    } as unknown as AstroCookies;
    const get = (file: string) =>
      download({ params: { file }, cookies } as unknown as APIContext);
    expect((await get("paquete.zip")).status).toBe(404);
    expect(
      await consumeRecovery(url.searchParams.get("clave")!, cookies, true),
    ).toBe(true);
    expect((await get("paquete.zip")).headers.get("Content-Type")).toBe(
      "application/zip",
    );
    expect(await (await get("licencia.pdf")).text()).toContain("%PDF");
    await db.update(paymentEvents).set({receivedAt: new Date(Date.now() - 2 * 86_400_000)})
      .where(eq(paymentEvents.provider, "gumroad"));
    await requestRecovery(testSale.purchase_email);
    expect(receiptMessages[before + 1]).toContain("caduca en 15 minutos");
    expect(receiptHtml[before + 1]).toContain("caduca en 15 minutos");
    const renewed = new URL(receiptMessages[before + 1].match(/https:\/\/\S+/)![0]);
    expect(await consumeRecovery(renewed.searchParams.get("clave")!, cookies, true)).toBe(true);
    expect((await get("paquete.zip")).status).toBe(200);
    vi.stubEnv("PAYMENTS_TEST_ONLY", "false");
    expect((await get("licencia.pdf")).status).toBe(404);
  });

  it("keeps the English checkout language in the order, PDF and purchase email", async () => {
    const { POST: checkout } = await import("../src/pages/api/checkout");
    const { applyVerifiedSale } = await import("../src/lib/payments/orders");
    const { runPaymentWorker } = await import("../src/lib/payments/worker");
    const { db } = client;
    const [fixture] = await db.select().from(beats).where(eq(beats.id, beatId));
    const slug = fixture.slug + "-en";
    const [insert] = await db.insert(beats).values({
      slug, genreId: fixture.genreId, title: "English beat", bpm: 120, musicalKey: "A minor",
      status: "available", priceUsdCents: 6000, privatePackagePath: "source.zip",
      samplesCleared: true, gumroadProductId: product + "-en", gumroadCheckoutUrl: productUrl + "-en",
      createdAt: new Date(),
    });
    const url = new URL("/api/checkout", origin);
    const response = await checkout({
      request: new Request(url, {
        method: "POST",
        body: new URLSearchParams({
          beat: slug, name: sale.full_name, email: sale.email, agreement: englishContractHash,
        }),
      }),
      url, clientAddress: "127.0.0.23",
    } as APIContext);
    expect(response.status).toBe(303);
    const purchase = {
      ...sale, product_id: product + "-en", id: id + "-en", currency: "USD",
      created_at: new Date().toISOString(),
    };
    const before = receiptMessages.length;
    await applyVerifiedSale(purchase);
    await runPaymentWorker();
    await applyVerifiedSale(purchase);
    await runPaymentWorker();
    const [order] = await db.select().from(orders).where(eq(orders.beatId, insert.insertId));
    expect(order.licenseTerms).toContain(englishContractSnapshot);
    expect(order.licenseTerms).toContain("Buyer acceptance");
    expect(order.licensePdfPath).toMatch(/\.pdf$/);
    expect(receiptMessages).toHaveLength(before + 1);
    expect(receiptMessages[before]).toContain("expires in 24 hours");
    expect(receiptMessages[before]).toContain("/en/recuperar-pedido?clave=");
    expect(receiptHtml[before]).toContain('lang="en"');
    expect(receiptHtml[before]).toContain("Access my files");
  });

  it("assigns one owner when two verified payments race for an unsold beat", async () => {
    const { applyVerifiedSale } = await import("../src/lib/payments/orders");
    const { db } = client;
    const [fixture] = await db.select().from(beats).where(eq(beats.id, beatId));
    const secondProduct = product + "-race";
    const [insert] = await db.insert(beats).values({
      slug: fixture.slug + "-race",
      title: "Prueba concurrente",
      genreId: fixture.genreId,
      bpm: fixture.bpm,
      musicalKey: fixture.musicalKey,
      status: "available",
      privatePackagePath: "source.zip",
      samplesCleared: true,
      gumroadProductId: secondProduct,
      createdAt: new Date(),
    });
    const first = {
      ...sale,
      currency: "USD",
      product_id: secondProduct,
      id: id + "-buyer1",
    };
    const second = {
      ...first,
      id: id + "-buyer2",
      email: "second@example.test",
    };
    await Promise.all([applyVerifiedSale(first), applyVerifiedSale(second)]);
    const rows = await db
      .select()
      .from(orders)
      .where(eq(orders.beatId, insert.insertId));
    const [updated] = await db
      .select()
      .from(beats)
      .where(eq(beats.id, insert.insertId));
    expect(rows.map((order) => order.status).sort()).toEqual([
      "paid",
      "review",
    ]);
    expect(updated.soldOrderId).toBe(
      rows.find((order) => order.status === "paid")?.id,
    );
    const paid = rows.find((order) => order.status === "paid")!;
    const { acceptOrderContract, issueGrant } = await import("../src/lib/payments/access");
    expect(await issueGrant(paid.id, paid.buyerEmail)).toBeUndefined();
    const version = hash(englishContractSnapshot);
    expect(await acceptOrderContract(paid.id, paid.buyerEmail, sale.full_name, "wrong")).toBe(false);
    expect(await acceptOrderContract(paid.id, "other@example.test", sale.full_name, version)).toBe(false);
    expect(await acceptOrderContract(paid.id, paid.buyerEmail, sale.full_name, version)).toBe(true);
    expect(await acceptOrderContract(paid.id, paid.buyerEmail, sale.full_name, version)).toBe(false);
    const [signed] = await db.select().from(orders).where(eq(orders.id, paid.id));
    expect(signed.licenseTerms).toContain(englishContractSnapshot);
    expect(signed.licenseTerms).toContain("Order with verified email");
    const review = rows.find((order) => order.status === "review")!;
    const jobs = await db
      .select()
      .from(orderJobs)
      .where(eq(orderJobs.orderId, review.id));
    expect(jobs.map((job) => job.kind)).toEqual(["disable"]);
  });
});
