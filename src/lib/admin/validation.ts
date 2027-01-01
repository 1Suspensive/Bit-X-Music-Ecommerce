import { z } from "zod";

export const beatStatusValues = [
  "draft",
  "available",
  "sold",
  "archived",
] as const;

export const beatStatusFilters = [
  "all",
  "available",
  "sold",
  "draft",
  "archived",
] as const;

export type BeatStatusFilter = (typeof beatStatusFilters)[number];

export const beatStatusLabel = {
  draft: "Borrador",
  available: "Disponible",
  reserved: "Reservado",
  sold: "Vendido",
  archived: "Archivado",
};

export const beatStatusLabels: Record<string, string> = {
  all: "Todos",
  available: "Disponibles",
  sold: "Vendidos",
  draft: "Borradores",
  archived: "Archivados",
  reserved: "Reservados",
};

const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const beatInputSchema = z.object({
  slug: z
    .string()
    .trim()
    .min(3, "El slug debe tener al menos 3 caracteres.")
    .max(128, "El slug es demasiado largo.")
    .regex(
      slugPattern,
      "Usa minúsculas, números y guiones (ej: beat-trap-01).",
    ),
  title: z
    .string()
    .trim()
    .min(2, "El título es obligatorio.")
    .max(160, "El título es demasiado largo."),
  genreId: z.coerce.number().int().positive("Selecciona un género."),
  bpm: z.coerce
    .number()
    .int("El BPM debe ser un entero.")
    .min(20, "El BPM mínimo es 20.")
    .max(300, "El BPM máximo es 300."),
  musicalKey: z
    .string()
    .trim()
    .min(1, "El tono es obligatorio.")
    .max(24, "El tono es demasiado largo."),
  mood: z.string().trim().max(48, "El mood es demasiado largo.").optional(),
  description: z
    .string()
    .trim()
    .max(4000, "La descripción es demasiado larga.")
    .optional(),
  tags: z
    .string()
    .trim()
    .max(400)
    .optional()
    .transform((value) =>
      (value ?? "")
        .split(",")
        .map((tag) => tag.trim())
        .filter(Boolean),
    ),
  price: z.coerce
    .number()
    .refine((value) => Number.isFinite(value), "El precio no es válido.")
    .refine((value) => value >= 1, "El precio mínimo es $1.")
    .refine((value) => value <= 1000, "El precio máximo es $1000.")
    .transform((value) => Math.round(value * 100)),
});

export type BeatInput = z.infer<typeof beatInputSchema>;

export const statusTransitionSchema = z.object({
  status: z.enum(beatStatusValues),
});

export const genreInputSchema = z.object({
  slug: z
    .string()
    .trim()
    .min(2, "El slug del género es obligatorio.")
    .max(64)
    .regex(slugPattern, "Usa minúsculas, números y guiones."),
  name: z.string().trim().min(2, "El nombre es obligatorio.").max(96),
  description: z.string().trim().max(1000).optional(),
  accentColor: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{6}$/, "Usa un color hexadecimal (#RRGGBB)."),
  seoTitle: z.string().trim().max(160).optional(),
  seoDescription: z.string().trim().max(200).optional(),
  sortOrder: z.coerce.number().int().min(0).max(999).default(0),
});

export type GenreInput = z.infer<typeof genreInputSchema>;

export function formToObject(form: FormData): Record<string, string> {
  const entries: Record<string, string> = Object.create(null);
  for (const [key, value] of form.entries()) {
    if (typeof value === "string") entries[key] = value;
  }
  return entries;
}

export function formatZodError(error: z.ZodError): string {
  return error.issues
    .map((issue) => issue.message)
    .filter((message, index, all) => all.indexOf(message) === index)
    .join(" ");
}
