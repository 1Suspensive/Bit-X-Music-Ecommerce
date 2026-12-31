import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { readEnv } from "../env";

export const PRICE_CENTS = 6000;
export const providerName = "gumroad";
export const paymentTestSlug = "bitx-beat-prueba-gumroad";
export const paymentTestProduct = "JMG6udoCOXmWXx8ZjYhrTw==";
export const paymentTestPackage = "payment-test/bitx-beat-prueba-gumroad.zip";
export const SITE_ORIGIN = () => new URL(requiredEnv("SITE_URL")).origin;
export const tokenPattern = /^[A-Za-z0-9_-]{43}$/;

export function requiredEnv(name: string): string {
  const value = readEnv(name)?.trim();
  if (!value) throw new Error(`Falta la variable ${name}.`);
  return value;
}

export function token() {
  return randomBytes(32).toString("base64url");
}

export function queueTimestamp() {
  // MySQL DATETIME without fractional seconds rounds up if given milliseconds.
  return new Date(Math.floor(Date.now() / 1000) * 1000);
}

export function hash(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

export function matchesSecret(actual: string, expected: string) {
  return (
    expected.length >= 43 &&
    timingSafeEqual(
      Buffer.from(hash(actual), "hex"),
      Buffer.from(hash(expected), "hex"),
    )
  );
}

export function duration(
  name: string,
  fallback: number,
  min: number,
  max: number,
) {
  const value = Number(readEnv(name));
  return Number.isInteger(value) && value >= min && value <= max
    ? value
    : fallback;
}

export function purchaseEnabled(slug?: string) {
  const testOnly = readEnv("PAYMENTS_TEST_ONLY") === "true";
  return (
    readEnv("PAYMENTS_ENABLED") === "true" &&
    (testOnly || readEnv("PAYMENTS_TEST_ONLY") === "false") &&
    (!slug || (testOnly ? slug === paymentTestSlug : slug !== paymentTestSlug)) &&
    Boolean(
      readEnv("GUMROAD_ACCESS_TOKEN") &&
      readEnv("GUMROAD_SELLER_ID") &&
      tokenPattern.test(readEnv("GUMROAD_WEBHOOK_PATH_SECRET") ?? "") &&
      readEnv("SESSION_SECRET") &&
      readEnv("MAIL_FROM") &&
      (readEnv("MAIL_PROVIDER") === "smtp"
        ? readEnv("SMTP_HOST") && readEnv("SMTP_USER") && readEnv("SMTP_PASS")
        : readEnv("RESEND_API_KEY")) &&
      readEnv("SITE_URL"),
    )
  );
}

export function syncConfigured() {
  return Boolean(readEnv("GUMROAD_ACCESS_TOKEN") && readEnv("GUMROAD_SELLER_ID") && readEnv("SITE_URL"));
}
