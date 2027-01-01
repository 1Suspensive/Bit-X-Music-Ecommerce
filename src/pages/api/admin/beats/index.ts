import type { APIRoute } from "astro";
import { requireAdmin, redirectTo } from "../../../../lib/admin/guard";
import { beatInputSchema, formToObject, formatZodError } from "../../../../lib/admin/validation";
import { createBeat, AdminDataError, UploadError } from "../../../../lib/admin/mutations";

export const prerender = false;

export const POST: APIRoute = async ({ request, cookies }) => {
  try {
    await requireAdmin(cookies);
  } catch {
    return redirectTo("/admin/login");
  }

  const form = await request.formData();
  const parsed = beatInputSchema.safeParse(formToObject(form));
  if (!parsed.success) {
    return redirectTo(
      `/admin/beats/nuevo?error=${encodeURIComponent(formatZodError(parsed.error))}`,
    );
  }

  try {
    const id = await createBeat(parsed.data, form);
    return redirectTo(`/admin/beats/${id}?ok=creado`);
  } catch (error) {
    const known = error instanceof AdminDataError || error instanceof UploadError;
    const message = known
      ? (error as Error).message
      : "No se pudo crear el beat.";
    if (!known) {
      console.error("[admin] Error al crear beat.", error);
    }
    return redirectTo(
      `/admin/beats/nuevo?error=${encodeURIComponent(message)}`,
    );
  }
};
