import {
  boolean,
  datetime,
  index,
  int,
  json,
  mysqlEnum,
  mysqlTable,
  primaryKey,
  text,
  uniqueIndex,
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
    gumroadProductId: varchar("gumroad_product_id", { length: 128 }).unique(),
    gumroadCheckoutUrl: varchar("gumroad_checkout_url", { length: 255 }),
    gumroadSync: json("gumroad_sync").$type<{
      key: string;
      link?: string;
      state: "pending" | "synced" | "error";
      error?: string;
    }>(),
    soldOrderId: int("sold_order_id").unique(),
    salesReconciledAt: datetime("sales_reconciled_at", { mode: "date" }),
  },
  (table) => ({
    beatsStatusGenreIdx: index("beats_status_genre_idx").on(
      table.status,
      table.genreId,
    ),
  }),
);

export const checkoutAcceptances = mysqlTable("checkout_acceptances", {
  beatId: int("beat_id").notNull().references(() => beats.id, { onDelete: "cascade" }),
  emailHash: varchar("email_hash", { length: 64 }).notNull(),
  buyerName: varchar("buyer_name", { length: 160 }).notNull(),
  contractHash: varchar("contract_hash", { length: 64 }).notNull(),
  acceptedAt: datetime("accepted_at", { mode: "date" }).notNull(),
}, (table) => ({
  key: primaryKey({ columns: [table.beatId, table.emailHash] }),
  date: index("checkout_acceptance_date").on(table.acceptedAt),
}));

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
    "disputed",
    "review",
  ])
    .notNull()
    .default("pending"),
  licensePdfPath: varchar("license_pdf_path", { length: 255 }),
  createdAt: datetime("created_at", { mode: "date" }).notNull(),
  paidAt: datetime("paid_at", { mode: "date" }),
  ipHash: varchar("ip_hash", { length: 64 }),
  packagePath: varchar("package_path", { length: 255 }),
  licenseTerms: text("license_terms"),
  paymentCheckedAt: datetime("payment_checked_at", { mode: "date" }),
  reviewReason: varchar("review_reason", { length: 64 }),
}, (table) => ({
  providerSale: uniqueIndex("orders_provider_sale_uq").on(table.provider, table.providerReference),
  buyerStatus: index("orders_buyer_status_idx").on(table.buyerEmail, table.status),
  paymentCheck: index("orders_payment_check_idx").on(table.provider, table.paymentCheckedAt),
}));

export const downloadGrants = mysqlTable("download_grants", {
  id: int("id").autoincrement().primaryKey(),
  orderId: int("order_id")
    .notNull()
    .references(() => orders.id),
  tokenHash: varchar("token_hash", { length: 128 }).notNull().unique(),
  expiresAt: datetime("expires_at", { mode: "date" }).notNull(),
  maxDownloads: int("max_downloads").notNull().default(10),
  downloadsCount: int("downloads_count").notNull().default(0),
  revokedAt: datetime("revoked_at", { mode: "date" }),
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
  processedAt: datetime("processed_at", { mode: "date" }),
  receivedAt: datetime("received_at", { mode: "date" }),
  attempts: int("attempts").notNull().default(0),
  nextAttemptAt: datetime("next_attempt_at", { mode: "date" }),
}, (table) => ({
  ready: index("payment_events_ready_idx").on(table.processedAt, table.nextAttemptAt),
}));

export const orderJobs = mysqlTable("order_jobs", {
  id: int("id").autoincrement().primaryKey(),
  orderId: int("order_id").notNull().references(() => orders.id),
  kind: mysqlEnum("kind", ["disable", "license", "email"]).notNull(),
  attempts: int("attempts").notNull().default(0),
  nextAttemptAt: datetime("next_attempt_at", { mode: "date" }).notNull(),
  completedAt: datetime("completed_at", { mode: "date" }),
}, (table) => ({
  orderKind: uniqueIndex("order_jobs_order_kind_uq").on(table.orderId, table.kind),
  ready: index("order_jobs_ready_idx").on(table.completedAt, table.nextAttemptAt),
}));

export const buyerTokens = mysqlTable("buyer_tokens", {
  tokenHash: varchar("token_hash", { length: 64 }).primaryKey(),
  email: varchar("email", { length: 160 }).notNull(),
  kind: mysqlEnum("kind", ["link", "session"]).notNull(),
  expiresAt: datetime("expires_at", { mode: "date" }).notNull(),
}, (table) => ({
  expiry: index("buyer_tokens_expiry_idx").on(table.expiresAt),
}));

export const requestLimits = mysqlTable("request_limits", {
  key: varchar("limit_key", { length: 64 }).primaryKey(),
  count: int("count").notNull(),
  expiresAt: datetime("expires_at", { mode: "date" }).notNull(),
}, (table) => ({
  expiry: index("request_limits_expiry_idx").on(table.expiresAt),
}));

export const faqs = mysqlTable("faqs", {
  id: int("id").autoincrement().primaryKey(),
  question: varchar("question", { length: 200 }).notNull(),
  answer: text("answer").notNull(),
  sortOrder: int("sort_order").notNull().default(0),
});

export const adminSessions = mysqlTable("admin_sessions", {
  tokenHash: varchar("token_hash", { length: 64 }).primaryKey(),
  email: varchar("email", { length: 160 }).notNull(),
  expiresAt: datetime("expires_at", { mode: "date" }).notNull(),
}, (table) => ({
  expiry: index("admin_session_expiry_idx").on(table.expiresAt),
}));

export const adminUsers = mysqlTable("admin_users", {
  id: int("id").autoincrement().primaryKey(),
  email: varchar("email", { length: 160 }).notNull().unique(),
  passwordHash: varchar("password_hash", { length: 255 }).notNull(),
  createdAt: datetime("created_at", { mode: "date" }).notNull(),
});
