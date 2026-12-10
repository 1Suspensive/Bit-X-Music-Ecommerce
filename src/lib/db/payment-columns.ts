import { pool } from "./client";
import type { RowDataPacket } from "mysql2";

let ready = false;
let retryAt = 0;
let pending: Promise<boolean> | undefined;

// Hostinger can deploy main before the DBA applies the additive payment migration.
export function hasCatalogPaymentColumns(): Promise<boolean> {
  if (ready || Date.now() < retryAt) return Promise.resolve(ready);
  pending ??= pool
    .query<(RowDataPacket & { total: number })[]>(
      `
    SELECT COUNT(*) AS total
    FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'beats'
      AND column_name IN ('gumroad_product_id', 'gumroad_checkout_url', 'sold_order_id')
  `,
    )
    .then(([rows]) => {
      ready = Number(rows[0]?.total) === 3;
      if (!ready) retryAt = Date.now() + 5_000;
      return ready;
    })
    .finally(() => {
      pending = undefined;
    });
  return pending;
}
