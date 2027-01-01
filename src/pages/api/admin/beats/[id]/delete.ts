import type { APIRoute } from "astro";
import { requireAdmin, redirectTo } from "../../../../../lib/admin/guard";
import { deleteBeat, AdminDataError } from "../../../../../lib/admin/mutations";

export const prerender = false;

export const POST: APIRoute = async ({ cookies, params }) => {
  try {
    await requireAdmin(cookies);
  } catch {
    return redirectTo("/admin/login");
  }

  const id = Number(params.id);
  if (!Number.isInteger(id) || id <= 0) return redirectTo("/admin?error=beat");

  try {
    await deleteBeat(id);
    return redirectTo("/admin?ok=eliminado");
  } catch (error) {
    const known = error instanceof AdminDataError;
    const message = known
      ? (error as Error).message
      : "No se pudo eliminar el beat.";
    if (!known) {
      console.error("[admin] Error al eliminar beat.", error);
    }
    return redirectTo(`/admin/beats/${id}?error=${encodeURIComponent(message)}`);
  }
};
