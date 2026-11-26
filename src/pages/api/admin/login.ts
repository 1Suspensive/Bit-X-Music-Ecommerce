import type { APIRoute } from "astro";
import {
  getAdminCredentials,
  verifyAdminPassword,
} from "../../../lib/auth/password";
import {
  createSessionToken,
  setSessionCookie,
} from "../../../lib/auth/session";
import { jsonError, redirectTo } from "../../../lib/admin/guard";

export const prerender = false;

export const POST: APIRoute = async ({ request, cookies }) => {
  const form = await request.formData();
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const password = String(form.get("password") ?? "");

  const credentials = getAdminCredentials();
  if (!credentials) {
    return redirectTo("/admin/login?error=config");
  }

  if (!email || email !== credentials.email.toLowerCase()) {
    return redirectTo("/admin/login?error=credenciales");
  }

  const valid = await verifyAdminPassword(credentials, password);
  if (!valid) {
    return redirectTo("/admin/login?error=credenciales");
  }

  try {
    const token = createSessionToken(credentials.email);
    setSessionCookie(cookies, token);
  } catch (error) {
    console.error("[admin] No se pudo crear la sesión.", error);
    return redirectTo("/admin/login?error=config");
  }

  return redirectTo("/admin");
};

export const GET: APIRoute = () => jsonError("Método no permitido.", 405);
