import { createHmac, randomBytes } from "node:crypto";
import { and, eq, gt } from "drizzle-orm";
import type { AstroCookies } from "astro";
import { db } from "../db/client";
import { adminSessions } from "../db/schema";
import { readEnv } from "../env";
import { getAdminCredentials } from "./password";

const secure = readEnv("SITE_URL")?.startsWith("https:") || readEnv("NODE_ENV") === "production";
export const SESSION_COOKIE = secure ? "__Host-bitx_admin" : "bitx_admin";
const SESSION_TTL_SECONDS = 2 * 60 * 60;

// Bind each session to the current credentials and persist only a digest.
function sessionKey(value: string | undefined) {
  const secret = readEnv("SESSION_SECRET")?.trim();
  const credentials = getAdminCredentials();
  if (!secret || secret.length < 16 || !credentials || !value || !/^[A-Za-z0-9_-]{43}$/.test(value)) return;
  return createHmac("sha256", secret)
    .update(JSON.stringify(["admin", credentials.email, credentials.passwordHash ?? credentials.password, value]))
    .digest("hex");
}

export async function readSession(cookies: AstroCookies): Promise<string | null> {
  const key = sessionKey(cookies.get(SESSION_COOKIE)?.value);
  if (!key) return null;
  const [session] = await db.select({ email: adminSessions.email }).from(adminSessions)
    .where(and(eq(adminSessions.tokenHash, key), gt(adminSessions.expiresAt, new Date())));
  return session?.email ?? null;
}

export async function setSessionCookie(cookies: AstroCookies, email: string) {
  const value = randomBytes(32).toString("base64url");
  const tokenHash = sessionKey(value);
  if (!tokenHash) throw new Error("Falta la configuración de sesión.");
  await db.insert(adminSessions).values({
    email, tokenHash, expiresAt: new Date(Date.now() + SESSION_TTL_SECONDS * 1000),
  });
  cookies.set(SESSION_COOKIE, value, {
    httpOnly: true, sameSite: "strict", secure, path: "/", maxAge: SESSION_TTL_SECONDS,
  });
}

export async function clearSessionCookie(cookies: AstroCookies) {
  const key = sessionKey(cookies.get(SESSION_COOKIE)?.value);
  if (key) await db.delete(adminSessions).where(eq(adminSessions.tokenHash, key));
  cookies.delete(SESSION_COOKIE, { path: "/", secure, httpOnly: true, sameSite: "strict" });
}
