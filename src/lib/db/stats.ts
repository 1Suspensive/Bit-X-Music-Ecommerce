import { and, count, eq, gte, isNotNull, sql, sum } from "drizzle-orm";
import { db } from "../db/client";
import { genreAccent } from "./queries";
import {
  beats as beatsTable,
  downloadGrants,
  genres as genresTable,
  orders,
} from "../db/schema";

export interface StatusBreakdown {
  status: string;
  total: number;
}

export interface GenreBreakdown {
  name: string;
  slug: string;
  accentColor: string;
  total: number;
  available: number;
  sold: number;
}

export interface MonthlyRevenue {
  month: string;
  orders: number;
  cents: number;
}

export interface CatalogStats {
  beatsTotal: number;
  statusBreakdown: StatusBreakdown[];
  genreBreakdown: GenreBreakdown[];
  avgPriceCents: number;
  withPackage: number;
  withPreview: number;
  missingCover: number;
  soldValueCents: number;
  availableValueCents: number;
  priceBands: { label: string; total: number }[];
  bpmBands: { label: string; total: number }[];
}

export interface SalesStats {
  paidOrders: number;
  grossCents: number;
  avgTicketCents: number;
  last30Orders: number;
  last30Cents: number;
  refundedOrders: number;
  monthly: MonthlyRevenue[];
  statuses: StatusBreakdown[];
  expiresGrants: number;
}

function emptyCatalog(): CatalogStats {
  return {
    beatsTotal: 0,
    statusBreakdown: [],
    genreBreakdown: [],
    avgPriceCents: 0,
    withPackage: 0,
    withPreview: 0,
    missingCover: 0,
    soldValueCents: 0,
    availableValueCents: 0,
    priceBands: [],
    bpmBands: [],
  };
}

function emptySales(): SalesStats {
  return {
    paidOrders: 0,
    grossCents: 0,
    avgTicketCents: 0,
    last30Orders: 0,
    last30Cents: 0,
    refundedOrders: 0,
    monthly: [],
    statuses: [],
    expiresGrants: 0,
  };
}

const priceBandSql = sql<string>`case
  when ${beatsTable.priceUsdCents} < 3000 then 'menos de $30'
  when ${beatsTable.priceUsdCents} < 6000 then '$30–$59'
  when ${beatsTable.priceUsdCents} < 9000 then '$60–$89'
  else '$90 o más'
end`;

const bpmBandSql = sql<string>`case
  when ${beatsTable.bpm} <= 100 then 'Lento (≤100)'
  when ${beatsTable.bpm} <= 140 then 'Medio (101–140)'
  else 'Rápido (>140)'
end`;

export async function getCatalogStats(): Promise<CatalogStats> {
  try {
    const [totals] = await db
      .select({
        beatsTotal: count(),
        avgPriceCents: sql<number>`coalesce(round(avg(${beatsTable.priceUsdCents})), 0)`,
        withPackage: sum(sql<number>`case when ${beatsTable.privatePackagePath} is null then 0 else 1 end`),
        withPreview: sum(sql<number>`case when ${beatsTable.previewPath} is null then 0 else 1 end`),
        missingCover: sum(sql<number>`case when ${beatsTable.coverPath} is null then 1 else 0 end`),
        soldValueCents: sum(sql<number>`case when ${beatsTable.status} = 'sold' then ${beatsTable.priceUsdCents} else 0 end`),
        availableValueCents: sum(
          sql<number>`case when ${beatsTable.status} = 'available' then ${beatsTable.priceUsdCents} else 0 end`,
        ),
      })
      .from(beatsTable);

    const statusRows = await db
      .select({ status: beatsTable.status, total: count() })
      .from(beatsTable)
      .groupBy(beatsTable.status);

    const genreRows = await db
      .select({
        name: genresTable.name,
        slug: genresTable.slug,
        accentColor: genresTable.accentColor,
        total: count(beatsTable.id),
        available: sum(sql<number>`case when ${beatsTable.status} = 'available' then 1 else 0 end`),
        sold: sum(sql<number>`case when ${beatsTable.status} = 'sold' then 1 else 0 end`),
      })
      .from(genresTable)
      .leftJoin(beatsTable, eq(beatsTable.genreId, genresTable.id))
      .groupBy(genresTable.id)
      .orderBy(sql`count(${beatsTable.id}) desc`);

    const priceRows = await db
      .select({ label: priceBandSql, total: count() })
      .from(beatsTable)
      .groupBy(priceBandSql);

    const bpmRows = await db
      .select({ label: bpmBandSql, total: count() })
      .from(beatsTable)
      .groupBy(bpmBandSql);

    const numeric = (value: unknown) => Number(value ?? 0);

    return {
      beatsTotal: numeric(totals?.beatsTotal),
      statusBreakdown: statusRows.map((row) => ({
        status: row.status,
        total: numeric(row.total),
      })),
      genreBreakdown: genreRows.map((row) => ({
        name: row.name,
        slug: row.slug,
        accentColor: genreAccent(row.accentColor),
        total: numeric(row.total),
        available: numeric(row.available),
        sold: numeric(row.sold),
      })),
      avgPriceCents: numeric(totals?.avgPriceCents),
      withPackage: numeric(totals?.withPackage),
      withPreview: numeric(totals?.withPreview),
      missingCover: numeric(totals?.missingCover),
      soldValueCents: numeric(totals?.soldValueCents),
      availableValueCents: numeric(totals?.availableValueCents),
      priceBands: priceRows.map((row) => ({
        label: row.label,
        total: numeric(row.total),
      })),
      bpmBands: bpmRows.map((row) => ({
        label: row.label,
        total: numeric(row.total),
      })),
    };
  } catch (error) {
    console.warn("[stats] No se pudieron calcular estadísticas de catálogo.", error);
    return emptyCatalog();
  }
}

export async function getSalesStats(): Promise<SalesStats> {
  try {
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

    const [totals] = await db
      .select({
        paidOrders: count(),
        grossCents: sql<number>`coalesce(sum(${orders.amountCents}), 0)`,
        last30Orders: sql<number>`coalesce(sum(case when ${orders.paidAt} >= ${thirtyDaysAgo} then 1 else 0 end), 0)`,
        last30Cents: sql<number>`coalesce(sum(case when ${orders.paidAt} >= ${thirtyDaysAgo} then ${orders.amountCents} else 0 end), 0)`,
      })
      .from(orders)
      .where(and(eq(orders.status, "paid"), isNotNull(orders.paidAt)));

    const [refunded] = await db
      .select({ total: count() })
      .from(orders)
      .where(eq(orders.status, "refunded"));

    const statusRows = await db
      .select({ status: orders.status, total: count() })
      .from(orders)
      .groupBy(orders.status);

    const monthlyRows = await db
      .select({
        month: sql<string>`date_format(${orders.paidAt}, '%Y-%m')`,
        orders: count(),
        cents: sql<number>`coalesce(sum(${orders.amountCents}), 0)`,
      })
      .from(orders)
      .where(and(eq(orders.status, "paid"), isNotNull(orders.paidAt)))
      .groupBy(sql`date_format(${orders.paidAt}, '%Y-%m')`)
      .orderBy(sql`date_format(${orders.paidAt}, '%Y-%m') desc`)
      .limit(6);

    const [grants] = await db
      .select({ total: count() })
      .from(downloadGrants)
      .where(gte(downloadGrants.expiresAt, new Date()));

    const numeric = (value: unknown) => Number(value ?? 0);
    const paidOrders = numeric(totals?.paidOrders);
    const grossCents = numeric(totals?.grossCents);

    return {
      paidOrders,
      grossCents,
      avgTicketCents: paidOrders > 0 ? Math.round(grossCents / paidOrders) : 0,
      last30Orders: numeric(totals?.last30Orders),
      last30Cents: numeric(totals?.last30Cents),
      refundedOrders: numeric(refunded?.total),
      statuses: statusRows.map((row) => ({
        status: row.status,
        total: numeric(row.total),
      })),
      monthly: monthlyRows.map((row) => ({
        month: row.month,
        orders: numeric(row.orders),
        cents: numeric(row.cents),
      })),
      expiresGrants: numeric(grants?.total),
    };
  } catch (error) {
    console.warn("[stats] No se pudieron calcular estadísticas de ventas.", error);
    return emptySales();
  }
}
