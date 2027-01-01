import type { APIRoute } from "astro";
import { requireAdmin, redirectTo } from "../../../../lib/admin/guard";
import { beatInputSchema, formToObject, formatZodError } from "../../../../lib/admin/validation";
import { updateBeat, AdminDataError, UploadError } from "../../../../lib/admin/mutations";

export const prerender = false;

export const POST: APIRoute = async ({ request, cookies, params }) => {
  try {
    await requireAdmin(cookies);
  } catch {
    return redirectTo("/admin/login");
  }

  const id = Number(params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return redirectTo("/admin?error=beat");
  }

  const form = await request.formData();
  const parsed = beatInputSchema.safeParse(formToObject(form));
  if (!parsed.success) {
    return redirectTo(
      `/admin/beats/${id}?error=${encodeURIComponent(formatZodError(parsed.error))}`,
    );
  }

  try {
    await updateBeat(id, parsed.data, form);
    return redirectTo(`/admin/beats/${id}?ok=guardado`);
  } catch (error) {
    const known = error instanceof AdminDataError || error instanceof UploadError;
    const message = known
      ? (error as Error).message
      : "No se pudo guardar el beat.";
    if (!known) {
      console.error("[admin] Error al guardar beat.", error);
    }
    return redirectTo(`/admin/beats/${id}?error=${encodeURIComponent(message)}`);
  }
};
