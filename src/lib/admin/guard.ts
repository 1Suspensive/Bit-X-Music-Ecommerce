import type { AstroCookies } from "astro";
import { readSession } from "../auth/session";

export class UnauthorizedError extends Error {}

export async function requireAdmin(cookies: AstroCookies): Promise<string> {
  const email = await readSession(cookies);
  if (!email) throw new UnauthorizedError("Sesión no autorizada.");
  return email;
}

export function jsonError(message: string, status = 400): Response {
  return new Response(JSON.stringify({ ok: false, error: message }), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}

export function jsonOk<T extends Record<string, unknown>>(data: T): Response {
  return new Response(JSON.stringify({ ok: true, ...data }), {
    status: 200,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}

export function redirectTo(location: string, status = 303): Response {
  return new Response(null, { status, headers: { Location: location } });
}
