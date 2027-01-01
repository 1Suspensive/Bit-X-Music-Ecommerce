import { eq, sql } from "drizzle-orm";
import { db } from "./db/client";
import { requestLimits } from "./db/schema";
import { hash } from "./payments/config";

export async function withinLimit(
  scope: string,
  value: string,
  max: number,
  seconds: number,
) {
  const bucket = Math.floor(Date.now() / (seconds * 1000));
  const key = hash(JSON.stringify([scope, value, bucket]));
  return db.transaction(async (tx) => {
    await tx
      .insert(requestLimits)
      .values({
        key,
        count: 1,
        expiresAt: new Date((bucket + 1) * seconds * 1000),
      })
      .onDuplicateKeyUpdate({
        set: { count: sql`${requestLimits.count} + 1` },
      });
    const [row] = await tx
      .select({ count: requestLimits.count })
      .from(requestLimits)
      .where(eq(requestLimits.key, key));
    return row.count <= max;
  });
}
