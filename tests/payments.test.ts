import { afterEach, describe, expect, it, vi } from "vitest";
import { gumroad, validateProduct } from "../src/lib/payments/gumroad";

const product = {
  id: "product-A",
  short_url: "https://bitxmusic.gumroad.com/l/fixture",
  price: 6000,
  currency: "usd",
  max_purchase_count: 1,
  sales_count: 0,
  customizable_price: false,
  published: false,
};
const sale = {
  id: "sale-A",
  seller_id: "seller-A",
  product_id: product.id,
  order_id: 42,
  price: 6000,
  currency: "usd",
  quantity: 1,
  email: "Buyer@example.com",
  created_at: "2026-12-01T12:00:00Z",
  refunded: false,
  disputed: false,
  dispute_won: false,
};

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("Gumroad verification", () => {
  it("requires the provider's successful sales list and the configured seller", async () => {
    vi.stubEnv("GUMROAD_ACCESS_TOKEN", "fixture-only");
    let listed = false;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: URL) =>
        Response.json(
          input.pathname === "/v2/sales"
            ? {
                success: true,
                sales: listed ? [{ id: sale.id, product_id: product.id }] : [],
              }
            : { success: true, sale },
        ),
      ),
    );
    expect(await gumroad.verifiedSale(sale.id, sale.seller_id)).toBeUndefined();
    listed = true;
    expect(await gumroad.verifiedSale(sale.id, "other-seller")).toBeUndefined();
    expect(await gumroad.verifiedSale(sale.id, sale.seller_id)).toMatchObject({
      email: "buyer@example.com",
    });
  });

  it("checks publication, inventory, fixed price and exact link", async () => {
    vi.stubEnv("GUMROAD_ACCESS_TOKEN", "fixture-only");
    const fields = { ...product };
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json({ success: true, product: fields })),
    );
    await expect(
      validateProduct(product.id, product.short_url, false),
    ).resolves.toMatchObject(product);
    await expect(
      validateProduct(product.id, product.short_url, true),
    ).rejects.toThrow();
    fields.published = true;
    await expect(
      validateProduct(product.id, product.short_url + "-other", true),
    ).rejects.toThrow();
    fields.max_purchase_count = 2;
    await expect(
      validateProduct(product.id, product.short_url, true),
    ).rejects.toThrow();
    fields.max_purchase_count = 1;
    fields.customizable_price = true;
    await expect(
      validateProduct(product.id, product.short_url, true),
    ).rejects.toThrow();
  });

  it("uses a fixed Gumroad host and parses only bounded sale notices", async () => {
    expect(gumroad.checkoutUrl(product.short_url)).toBe(
      product.short_url + "?wanted=true",
    );
    expect(() =>
      gumroad.checkoutUrl("https://gumroad.com.example.com/l/fixture"),
    ).toThrow();
    expect(() =>
      gumroad.checkoutUrl(product.short_url + "?quantity=5"),
    ).toThrow();
    const request = (body: string) =>
      new Request("https://staging.example.com/webhook", {
        method: "POST",
        body,
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
      });
    expect(
      await gumroad.readNotice(request("sale_id=sale-A&test=true")),
    ).toEqual({ saleId: "sale-A", test: true });
    expect(
      await gumroad.readNotice(
        request("sale_id=sale-A&padding=" + "x".repeat(65536)),
      ),
    ).toBeUndefined();
  });
});
