import { readFile } from "node:fs/promises";
import type { RowDataPacket } from "mysql2";
import { pool } from "../src/lib/db/client";
import { hasGumroadSync } from "../src/lib/db/payment-columns";

export async function migrateGumroadSync() {
  const [tables] = await pool.query<RowDataPacket[]>(`
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = DATABASE() AND table_name = 'checkout_acceptances'
  `);
  if (!tables.length) {
    const migration = new URL("../drizzle/0004_checkout_acceptances.sql", import.meta.url);
    await pool.query(await readFile(migration, "utf8"));
  }
  if (await hasGumroadSync()) return;
  const sql = await readFile(new URL("../drizzle/0003_gumroad_admin_sync.sql", import.meta.url), "utf8");
  try {
    await pool.query(sql);
  } catch (error) {
    if ((error as { code?: string }).code !== "ER_DUP_FIELDNAME") throw error;
  }
}

const existingObjectErrors = new Set([
  "ER_TABLE_EXISTS_ERROR",
  "ER_DUP_FIELDNAME",
  "ER_DUP_KEYNAME",
  "ER_FK_DUP_NAME",
]);

export async function migrateExistingPayments() {
  const connection = await pool.getConnection();
  const lock = "bitx-phase4-schema";
  try {
    const [locks] = await connection.query<
      (RowDataPacket & { acquired: number })[]
    >("SELECT GET_LOCK(?, 0) AS acquired", [lock]);
    if (locks[0]?.acquired !== 1)
      throw new Error("La migración ya está en ejecución.");
    try {
      const [tables] = await connection.query<
        (RowDataPacket & { total: number })[]
      >(`
        SELECT COUNT(*) AS total FROM information_schema.tables
        WHERE table_schema = DATABASE()
          AND table_name IN ('beats','orders','download_grants','payment_events')
      `);
      if (Number(tables[0]?.total) !== 4)
        throw new Error("Falta el esquema base de Bit X Music.");
      const migration = await readFile(
        new URL("../drizzle/0002_gumroad_payments.sql", import.meta.url),
        "utf8",
      );
      for (const statement of migration
        .split("--> statement-breakpoint")
        .map((part) => part.trim())
        .filter(Boolean)) {
        try {
          await connection.query(statement);
        } catch (error) {
          const code = (error as { code?: string }).code;
          if (!code || !existingObjectErrors.has(code)) throw error;
        }
      }
      console.log("Esquema de pagos verificado.");
    } finally {
      await connection.query("DO RELEASE_LOCK(?)", [lock]);
    }
  } finally {
    connection.release();
  }
}
