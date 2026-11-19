import { drizzle } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";
import * as schema from "./schema";

const viteEnv = import.meta.env as { DATABASE_URL?: string } | undefined;
const databaseUrl = viteEnv?.DATABASE_URL ?? process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error(
    "DATABASE_URL no está configurada. Copia .env.example a .env y ajústala a tu MySQL local.",
  );
}

export const pool = mysql.createPool(databaseUrl);

export const db = drizzle(pool, { schema, mode: "default" });
