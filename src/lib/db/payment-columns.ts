import { pool } from "./client";
import type { RowDataPacket } from "mysql2";

let ready = false;
let syncReady = false;
let retryAt = 0;
let pending: Promise<boolean> | undefined;

// Hostinger can deploy main before the DBA applies the additive payment migration.
export function hasCatalogPaymentColumns(): Promise<boolean> {
  if (syncReady || Date.now() < retryAt) return Promise.resolve(ready);
  pending ??= pool
    .query<(RowDataPacket & { total: number; sync: number })[]>(
      `
    SELECT COUNT(*) AS total, SUM(column_name = 'gumroad_sync') AS sync
    FROM information_schema.columns
    WHERE table_schema = DATABASE() AND table_name = 'beats'
      AND column_name IN ('gumroad_product_id', 'gumroad_checkout_url', 'sold_order_id', 'gumroad_sync')
  `,
    )
    .then(([rows]) => {
      syncReady = Number(rows[0]?.sync) === 1;
      ready = Number(rows[0]?.total) === (syncReady ? 4 : 3);
      if (!syncReady) retryAt = Date.now() + 5_000;
      return ready;
    })
    .finally(() => {
      pending = undefined;
    });
  return pending;
}

export async function hasGumroadSync() {
  return (await hasCatalogPaymentColumns()) && syncReady;
}
