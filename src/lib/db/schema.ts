import {
  boolean,
  datetime,
  index,
  int,
  json,
  mysqlEnum,
  mysqlTable,
  text,
  varchar,
} from "drizzle-orm/mysql-core";

export const genres = mysqlTable("genres", {
  id: int("id").autoincrement().primaryKey(),
  slug: varchar("slug", { length: 64 }).notNull().unique(),
  name: varchar("name", { length: 96 }).notNull(),
  description: text("description"),
  seoTitle: varchar("seo_title", { length: 160 }),
  seoDescription: varchar("seo_description", { length: 200 }),
  accentColor: varchar("accent_color", { length: 9 }),
  sortOrder: int("sort_order").notNull().default(0),
});

export const beats = mysqlTable(
  "beats",
  {
    id: int("id").autoincrement().primaryKey(),
    slug: varchar("slug", { length: 128 }).notNull().unique(),
    title: varchar("title", { length: 160 }).notNull(),
    genreId: int("genre_id")
      .notNull()
      .references(() => genres.id),
    bpm: int("bpm").notNull(),
    musicalKey: varchar("musical_key", { length: 24 }).notNull(),
    mood: varchar("mood", { length: 48 }),
    tags: json("tags").$type<string[]>(),
    description: text("description"),
    priceUsdCents: int("price_usd_cents").notNull().default(6000),
    status: mysqlEnum("status", [
      "draft",
      "available",
      "reserved",
      "sold",
      "archived",
    ])
      .notNull()
      .default("draft"),
    reservedUntil: datetime("reserved_until", { mode: "date" }),
    coverPath: varchar("cover_path", { length: 255 }),
    previewPath: varchar("preview_path", { length: 255 }),
    waveformPath: varchar("waveform_path", { length: 255 }),
    privateWavPath: varchar("private_wav_path", { length: 255 }),
    privatePackagePath: varchar("private_package_path", { length: 255 }),
    samplesCleared: boolean("samples_cleared").notNull().default(false),
    createdAt: datetime("created_at", { mode: "date" }).notNull(),
    publishedAt: datetime("published_at", { mode: "date" }),
    soldAt: datetime("sold_at", { mode: "date" }),
  },
  (table) => ({
    beatsStatusGenreIdx: index("beats_status_genre_idx").on(
      table.status,
      table.genreId,
    ),
  }),
);

export const orders = mysqlTable("orders", {
  id: int("id").autoincrement().primaryKey(),
  publicToken: varchar("public_token", { length: 64 }).notNull().unique(),
  beatId: int("beat_id")
    .notNull()
    .references(() => beats.id),
  buyerEmail: varchar("buyer_email", { length: 160 }).notNull(),
  buyerName: varchar("buyer_name", { length: 160 }),
  amountCents: int("amount_cents").notNull(),
  currency: varchar("currency", { length: 8 }).notNull().default("USD"),
  provider: varchar("provider", { length: 32 }).notNull(),
  providerReference: varchar("provider_reference", { length: 128 }),
  status: mysqlEnum("status", [
    "pending",
    "paid",
    "failed",
    "expired",
    "refunded",
  ])
    .notNull()
    .default("pending"),
  licensePdfPath: varchar("license_pdf_path", { length: 255 }),
  createdAt: datetime("created_at", { mode: "date" }).notNull(),
  paidAt: datetime("paid_at", { mode: "date" }),
  ipHash: varchar("ip_hash", { length: 64 }),
});

export const downloadGrants = mysqlTable("download_grants", {
  id: int("id").autoincrement().primaryKey(),
  orderId: int("order_id")
    .notNull()
    .references(() => orders.id),
  tokenHash: varchar("token_hash", { length: 128 }).notNull().unique(),
  expiresAt: datetime("expires_at", { mode: "date" }).notNull(),
  maxDownloads: int("max_downloads").notNull().default(10),
  downloadsCount: int("downloads_count").notNull().default(0),
  createdAt: datetime("created_at", { mode: "date" }).notNull(),
});

export const downloadLogs = mysqlTable("download_logs", {
  id: int("id").autoincrement().primaryKey(),
  grantId: int("grant_id")
    .notNull()
    .references(() => downloadGrants.id),
  fileKey: varchar("file_key", { length: 160 }).notNull(),
  ipHash: varchar("ip_hash", { length: 64 }),
  userAgent: varchar("user_agent", { length: 255 }),
  createdAt: datetime("created_at", { mode: "date" }).notNull(),
});

export const paymentEvents = mysqlTable("payment_events", {
  id: int("id").autoincrement().primaryKey(),
  provider: varchar("provider", { length: 32 }).notNull(),
  eventId: varchar("event_id", { length: 128 }).notNull().unique(),
  payloadJson: json("payload_json"),
  processedAt: datetime("processed_at", { mode: "date" }).notNull(),
});

export const faqs = mysqlTable("faqs", {
  id: int("id").autoincrement().primaryKey(),
  question: varchar("question", { length: 200 }).notNull(),
  answer: text("answer").notNull(),
  sortOrder: int("sort_order").notNull().default(0),
});

export const adminUsers = mysqlTable("admin_users", {
  id: int("id").autoincrement().primaryKey(),
  email: varchar("email", { length: 160 }).notNull().unique(),
  passwordHash: varchar("password_hash", { length: 255 }).notNull(),
  createdAt: datetime("created_at", { mode: "date" }).notNull(),
});
