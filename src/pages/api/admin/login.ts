import type { APIRoute } from "astro";
import {
  getAdminCredentials,
  verifyAdminPassword,
} from "../../../lib/auth/password";
import { setSessionCookie } from "../../../lib/auth/session";
import { withinLimit } from "../../../lib/rate-limit";
import { jsonError, redirectTo } from "../../../lib/admin/guard";

export const prerender = false;

export const POST: APIRoute = async ({ request, cookies, clientAddress }) => {
  if (!(await withinLimit("admin-login", clientAddress, 8, 900)))
    return redirectTo("/admin/login?error=limite");
  if (!request.headers.get("content-type")?.startsWith("application/x-www-form-urlencoded"))
    return jsonError("Solicitud inválida.", 415);
  const form = await request.formData();
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const password = String(form.get("password") ?? "");

  const credentials = getAdminCredentials();
  if (!credentials) {
    return redirectTo("/admin/login?error=config");
  }

  if (!email || email.length > 160 || !password || password.length > 1024) {
    return redirectTo("/admin/login?error=credenciales");
  }
  if (!(await withinLimit("admin-account", email, 20, 900))) {
    return redirectTo("/admin/login?error=limite");
  }
  const valid = await verifyAdminPassword(credentials, password);
  if (!valid || email !== credentials.email.toLowerCase()) {
    return redirectTo("/admin/login?error=credenciales");
  }

  try {
    await setSessionCookie(cookies, credentials.email);
  } catch (error) {
    console.error("[admin] No se pudo crear la sesión.", error);
    return redirectTo("/admin/login?error=config");
  }

  return redirectTo("/admin");
};

export const GET: APIRoute = () => jsonError("Método no permitido.", 405);
