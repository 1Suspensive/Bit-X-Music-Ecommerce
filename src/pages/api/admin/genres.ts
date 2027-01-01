import type { APIRoute } from "astro";
import { requireAdmin, redirectTo } from "../../../lib/admin/guard";
import { genreInputSchema, formToObject, formatZodError } from "../../../lib/admin/validation";
import { createGenre, AdminDataError } from "../../../lib/admin/mutations";

export const prerender = false;

export const POST: APIRoute = async ({ request, cookies }) => {
  try {
    await requireAdmin(cookies);
  } catch {
    return redirectTo("/admin/login");
  }

  const form = await request.formData();
  const parsed = genreInputSchema.safeParse(formToObject(form));
  if (!parsed.success) {
    return redirectTo(
      `/admin/generos?error=${encodeURIComponent(formatZodError(parsed.error))}`,
    );
  }

  try {
    await createGenre(parsed.data);
    return redirectTo("/admin/generos?ok=creado");
  } catch (error) {
    const known = error instanceof AdminDataError;
    const message = known
      ? (error as Error).message
      : "No se pudo crear el género.";
    if (!known) {
      console.error("[admin] Error al crear género.", error);
    }
    return redirectTo(`/admin/generos?error=${encodeURIComponent(message)}`);
  }
};
