import { z } from "zod";
import { PRICE_CENTS, requiredEnv } from "./config";

const id = z.string().regex(/^[A-Za-z0-9_+/=-]{1,128}$/);
export const saleId = id;
const saleSchema = z.object({
  id,
  seller_id: id,
  product_id: id,
  price: z.number().int().nonnegative(),
  currency: z
    .string()
    .length(3)
    .transform((value) => value.toUpperCase()),
  quantity: z.number().int().positive(),
  email: z
    .string()
    .email()
    .max(160)
    .transform((value) => value.toLowerCase()),
  created_at: z.string().datetime({ offset: true }),
  full_name: z.string().trim().max(160).optional().nullable(),
  order_id: z.number().int().positive().optional(),
  refunded: z.boolean(),
  partially_refunded: z.boolean().optional(),
  disputed: z.boolean(),
  dispute_won: z.boolean(),
  chargedback: z.boolean().optional(),
  access_revoked: z.boolean().optional(),
  is_gift_receiver_purchase: z.boolean().optional(),
  is_gift_sender_purchase: z.boolean().optional(),
  giftee_email: z.string().optional(),
  gifter_email: z.string().optional(),
  is_recurring_billing: z.boolean().optional(),
  is_bundle_purchase: z.boolean().optional(),
  is_bundle_product_purchase: z.boolean().optional(),
  is_additional_contribution: z.boolean().optional(),
  test: z.boolean().optional(),
  purchaser_id: id.nullish(),
  purchase_email: z
    .string()
    .email()
    .max(160)
    .toLowerCase()
    .nullish()
    .catch(undefined),
});

export type GumroadSale = z.infer<typeof saleSchema>;
export const events = ["sale", "refund", "dispute", "dispute_won"] as const;
const noticeSchema = z
  .object({
    sale_id: id.optional(),
    id: id.optional(),
    test: z
      .union([z.boolean(), z.enum(["true", "false", "1", "0"])])
      .optional(),
  })
  .refine((notice) => Boolean(notice.sale_id ?? notice.id));

const productSchema = z.object({
  id,
  short_url: z.string().url(),
  price: z.number().int(),
  currency: z.string(),
  max_purchase_count: z.number().int().nullable(),
  remaining_for_sale_count: z.number().int().nullable().optional(),
  sales_count: z.number().int().optional(),
  customizable_price: z.boolean(),
  quantity_enabled: z.boolean().nullable().optional(),
  published: z.boolean(),
  native_type: z.string().nullable().optional(),
  subscription_duration: z.string().nullable().optional(),
  purchasing_power_parity_prices: z.record(z.unknown()).nullable().optional(),
});

export class GumroadError extends Error {
  constructor(readonly status: number) {
    super(`La API de Gumroad no confirmó la operación (${status}).`);
  }
}

async function api(
  route: string,
  method = "GET",
  params: Record<string, unknown> = {},
) {
  const url = new URL("/v2/" + route, "https://api.gumroad.com");
  const options: RequestInit = {
    method,
    headers: { Authorization: "Bearer " + requiredEnv("GUMROAD_ACCESS_TOKEN") },
    signal: AbortSignal.timeout(15_000),
    redirect: "error",
  };
  if (method === "GET") {
    for (const [key, value] of Object.entries(params)) url.searchParams.set(key, String(value));
  } else if (route === "products" || (method === "PUT" && /^products\/[^/]+$/.test(route))) {
    options.headers = { ...options.headers, "Content-Type": "application/json" };
    options.body = JSON.stringify(params);
  } else {
    options.body = new URLSearchParams(params as Record<string, string>);
  }

  const response = await fetch(url, options);
  const body = z
    .object({ success: z.boolean() })
    .passthrough()
    .safeParse(await response.json().catch(() => null));
  if (!response.ok || !body.success || !body.data.success)
    throw new GumroadError(response.status);
  return body.data;
}

export function checkoutUrl(input: string) {
  const url = new URL(input);
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.port ||
    !/^(?:[a-z0-9-]+\.)?gumroad\.com$/i.test(url.hostname) ||
    !/^\/l\/[a-z0-9_-]+\/?$/i.test(url.pathname) ||
    url.search ||
    url.hash
  ) {
    throw new Error(
      "La URL debe ser el enlace base de un producto de Gumroad.",
    );
  }
  url.searchParams.set("wanted", "true");
  return url.toString();
}

async function account() {
  const data = await api("user");
  return z
    .object({
      user_id: id,
      email: z.string().email().toLowerCase().nullish().catch(undefined),
    })
    .parse(data.user);
}

async function product(productId: string) {
  const data = await api("products/" + encodeURIComponent(id.parse(productId)));
  return productSchema.parse(data.product);
}

export async function verifySeller() {
  if ((await account()).user_id !== requiredEnv("GUMROAD_SELLER_ID"))
    throw new Error("El token corresponde a otro vendedor.");
}

export async function findProductByLink(link: string, newTitle?: string) {
  const expected = new URL(link);
  const visited = new Set<string>();
  let sameName = false;
  let cursor = "";
  do {
    const result = await api("products", "GET", cursor ? { page_key: cursor } : {});
    const page = z.object({
      products: z.array(z.object({ id, short_url: z.string().url(), name: z.string().optional() })),
      next_page_key: z.string().nullish(),
      next_page_url: z.string().nullish(),
    }).parse(result);
    const match = page.products.find((item) => {
      const url = new URL(item.short_url);
      return url.pathname.replace(/\/$/, "") === expected.pathname.replace(/\/$/, "");
    });
    if (match) return product(match.id);
    if (newTitle && page.products.some((item) => item.name?.trim().toLowerCase() === newTitle.trim().toLowerCase()))
      sameName = true;
    cursor = page.next_page_key ?? (page.next_page_url
      ? new URL(page.next_page_url, "https://api.gumroad.com").searchParams.get("page_key")
      : null) ?? "";
    if (visited.has(cursor)) throw new Error("Gumroad devolvió un cursor repetido.");
    visited.add(cursor);
  } while (cursor);
  if (sameName) return "same-name" as const;
}

export async function saveProduct(
  fields: { name: string; description: string; tags: string[] },
  productId?: string,
  key?: string,
) {
  const result = productId
    ? await api("products/" + encodeURIComponent(id.parse(productId)), "PUT", fields)
    : await api("products", "POST", {
        ...fields,
        draft: true,
        published: false,
        native_type: "digital",
        price: PRICE_CENTS,
        price_currency_type: "usd",
        customizable_price: false,
        max_purchase_count: 1,
        custom_permalink: key,
        custom_receipt_text: "Accede a tus archivos en BITXMUSIC con el correo de tu compra.",
        rich_content: [{
          title: "Acceso a tu pedido",
          description: { type: "doc", content: [{
            type: "paragraph",
            content: [{ type: "text", text: "Recuperar pedido en BITXMUSIC",
              marks: [{ type: "link", attrs: { href: new URL("/recuperar-pedido", requiredEnv("SITE_URL")).href } }] }],
          }] },
        }],
      });
  return productSchema.parse(result.product);
}

export async function enableProduct(productId: string) {
  await api("products/" + encodeURIComponent(id.parse(productId)) + "/enable", "PUT");
}

export async function validateProduct(
  productId: string,
  url: string,
  requirePublished: boolean,
) {
  const remote = await product(productId);
  checkProduct(remote, productId, url, requirePublished);
  return remote;
}

export function checkProduct(
  remote: z.infer<typeof productSchema>,
  productId: string,
  url: string,
  requirePublished: boolean,
) {
  if (
    remote.id !== productId ||
    checkoutUrl(remote.short_url) !== checkoutUrl(url) ||
    remote.currency.toLowerCase() !== "usd" ||
    remote.price !== PRICE_CENTS ||
    remote.max_purchase_count !== 1 ||
    remote.customizable_price ||
    remote.quantity_enabled ||
    (remote.native_type && remote.native_type !== "digital") ||
    remote.subscription_duration ||
    (remote.purchasing_power_parity_prices &&
      Object.keys(remote.purchasing_power_parity_prices).length) ||
    (remote.remaining_for_sale_count ??
      (remote.sales_count === 0 ? 1 : null)) !== 1 ||
    (requirePublished && !remote.published)
  ) {
    throw new Error(
      "Gumroad debe confirmar el enlace, el precio fijo de USD 60 y una unidad disponible.",
    );
  }
}

export async function* successfulSales(
  productId: string,
  after?: string,
  orderId?: number,
) {
  const params: Record<string, string> = { product_id: productId };
  if (after) params.after = after;
  if (orderId) params.order_id = String(orderId);
  const visited = new Set<string>();
  do {
    const data = await api("sales", "GET", params);
    const list = z
      .object({
        sales: z.array(z.object({ id, product_id: id })),
        next_page_key: z.string().nullable().optional(),
        next_page_url: z.string().nullable().optional(),
      })
      .parse(data);
    yield* list.sales.filter((sale) => sale.product_id === productId);
    const cursor =
      list.next_page_key ??
      (list.next_page_url
        ? new URL(
            list.next_page_url,
            "https://api.gumroad.com",
          ).searchParams.get("page_key")
        : null);
    if (!cursor) return;
    if (visited.has(cursor))
      throw new Error("Gumroad devolvió un cursor repetido.");
    visited.add(cursor);
    params.page_key = cursor;
  } while (params.page_key);
}

export async function saleDetails(reference: string, sellerTest = false) {
  const raw = await api("sales/" + encodeURIComponent(id.parse(reference)));
  // A seller test has no charge to refund. Keep strict refund validation for paid sales.
  if (sellerTest) {
    return saleSchema
      .extend({
        refunded: z
          .boolean()
          .nullish()
          .transform((value) => value ?? false),
        partially_refunded: z
          .boolean()
          .nullish()
          .transform((value) => value ?? false),
      })
      .parse(raw.sale);
  }
  return saleSchema.parse(raw.sale);
}

async function verifiedSale(
  reference: string,
  sellerId: string,
  knownSuccessful = false,
) {
  const sale = await saleDetails(reference);
  if (
    sale.id !== reference ||
    sale.seller_id !== sellerId ||
    sale.test ||
    sale.purchaser_id === sellerId ||
    sale.is_gift_receiver_purchase
  )
    return;
  if (knownSuccessful) return sale;
  for await (const listed of successfulSales(
    sale.product_id,
    sale.created_at.slice(0, 10),
    sale.order_id,
  )) {
    if (listed.id === reference) return sale;
  }
}

async function readNotice(request: Request) {
  const type = request.headers
    .get("content-type")
    ?.split(";")[0]
    ?.trim()
    .toLowerCase();
  if (
    type !== "application/json" &&
    type !== "application/x-www-form-urlencoded"
  )
    return;
  const reader = request.body?.getReader();
  if (!reader) return;
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const chunk = await reader.read();
    if (chunk.done) break;
    size += chunk.value.length;
    if (size > 64 * 1024) {
      await reader.cancel();
      return;
    }
    chunks.push(chunk.value);
  }
  const body = Buffer.concat(chunks).toString("utf8");
  const parsed = noticeSchema.safeParse(
    type === "application/json"
      ? JSON.parse(body)
      : Object.fromEntries(new URLSearchParams(body)),
  );
  if (!parsed.success) return;
  const { sale_id, id, test } = parsed.data;
  const reference = sale_id ?? id;
  if (reference)
    return {
      saleId: reference,
      test: test === true || test === "true" || test === "1",
    };
}

export interface PaymentProvider {
  checkoutUrl(url: string): string;
  readNotice(request: Request): ReturnType<typeof readNotice>;
  verifiedSale(
    reference: string,
    sellerId: string,
    knownSuccessful?: boolean,
  ): Promise<GumroadSale | undefined>;
  disableProduct(productId: string): Promise<void>;
}

export const gumroad: PaymentProvider = {
  checkoutUrl,
  readNotice,
  verifiedSale,
  async disableProduct(productId) {
    if ((await product(productId)).published) {
      await api(
        "products/" + encodeURIComponent(productId) + "/disable",
        "PUT",
      );
    }
  },
};

export { account as gumroadAccount };

export async function subscribe(url: URL, sendTest = false) {
  if (url.protocol !== "https:") throw new Error("El webhook requiere HTTPS.");
  for (const event of events) {
    const endpoint = new URL(url.toString());
    endpoint.pathname += "/" + event;
    const existing = await api("resource_subscriptions", "GET", {
      resource_name: event,
      current_oauth_application_only: "true",
    });
    const subscriptionSchema = z.object({ id, post_url: z.string() });
    const subscriptions = z
      .array(subscriptionSchema)
      .parse(existing.resource_subscriptions);
    let subscription = subscriptions.find(
      (item) => item.post_url === endpoint.toString(),
    );
    if (!subscription) {
      const created = await api("resource_subscriptions", "PUT", {
        resource_name: event,
        post_url: endpoint.toString(),
      });
      subscription = subscriptionSchema.parse(created.resource_subscription);
    }
    if (sendTest) {
      await api(
        "resource_subscriptions/" +
          encodeURIComponent(subscription.id) +
          "/test_event",
        "POST",
      );
    }
  }
}
