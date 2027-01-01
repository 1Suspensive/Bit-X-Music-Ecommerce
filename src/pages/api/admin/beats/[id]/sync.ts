import type { APIRoute } from "astro";
import { requireAdmin, redirectTo } from "../../../../../lib/admin/guard";
import { adminSyncStatus, syncBeat, withBeatLock } from "../../../../../lib/admin/gumroad-sync";
import { AdminDataError } from "../../../../../lib/admin/errors";

export const prerender = false;

export const POST: APIRoute = async ({ request, cookies, params }) => {
  try {
    await requireAdmin(cookies);
  } catch {
    return redirectTo("/admin/login");
  }
  const id = Number(params.id);
  if (!Number.isSafeInteger(id) || id < 1) return redirectTo("/admin?error=beat");
  const form = await request.formData();
  const url = String(form.get("gumroadUrl") ?? "").trim();
  const editor = `/admin/beats/${id}`;
  try {
    await withBeatLock(id, async () => {
      const current = await adminSyncStatus(id);
      if (!url && !current?.sync && !current?.productId)
        throw new AdminDataError("Escribe el enlace del producto existente.");
      await syncBeat(id, url || undefined);
    });
    return redirectTo(editor + "?ok=sincronizado");
  } catch (error) {
    const message = error instanceof AdminDataError ? error.message : "No se pudo sincronizar con Gumroad.";
    return redirectTo(editor + "?error=" + encodeURIComponent(message));
  }
};
