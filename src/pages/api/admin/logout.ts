import type { APIRoute } from "astro";
import { clearSessionCookie } from "../../../lib/auth/session";
import { redirectTo } from "../../../lib/admin/guard";

export const prerender = false;

export const POST: APIRoute = async ({ cookies }) => {
  await clearSessionCookie(cookies);
  return redirectTo("/admin/login");
};
