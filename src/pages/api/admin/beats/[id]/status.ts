import type { APIRoute } from "astro";
import { requireAdmin, redirectTo } from "../../../../../lib/admin/guard";
import { statusTransitionSchema, formToObject, formatZodError } from "../../../../../lib/admin/validation";
import { changeBeatStatus, AdminDataError } from "../../../../../lib/admin/mutations";

export const prerender = false;

export const POST: APIRoute = async ({ request, cookies, params }) => {
  try {
    await requireAdmin(cookies);
  } catch {
    return redirectTo("/admin/login");
  }

  const id = Number(params.id);
  if (!Number.isInteger(id) || id <= 0) return redirectTo("/admin?error=beat");

  const form = await request.formData();
  const parsed = statusTransitionSchema.safeParse(formToObject(form));
  if (!parsed.success) {
    return redirectTo(
      `/admin/beats/${id}?error=${encodeURIComponent(formatZodError(parsed.error))}`,
    );
  }

  try {
    await changeBeatStatus(id, parsed.data.status);
    return redirectTo(`/admin/beats/${id}?ok=estado`);
  } catch (error) {
    const known = error instanceof AdminDataError;
    const message = known
      ? (error as Error).message
      : "No se pudo cambiar el estado.";
    if (!known) {
      console.error("[admin] Error al cambiar estado.", error);
    }
    return redirectTo(`/admin/beats/${id}?error=${encodeURIComponent(message)}`);
  }
};
