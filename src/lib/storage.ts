import { randomBytes } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { readEnv } from "./env";

export const PUBLIC_STORAGE_DIR = path.resolve(
  readEnv("PUBLIC_STORAGE_DIR") ?? "./storage/public",
);
export const PRIVATE_STORAGE_DIR = path.resolve(
  readEnv("PRIVATE_STORAGE_DIR") ?? "./storage/private",
);

export const MAX_COVER_BYTES = 8 * 1024 * 1024;
export const MAX_PREVIEW_BYTES = 24 * 1024 * 1024;
export const MAX_PACKAGE_BYTES = 512 * 1024 * 1024;
export const MAX_WAV_BYTES = 512 * 1024 * 1024;
export const MAX_WAVEFORM_BYTES = 2 * 1024 * 1024;

export class UploadError extends Error {}

type FileKind = "image" | "preview" | "waveform" | "wav" | "package";

const IMAGE_EXTENSIONS = [".webp", ".jpg", ".jpeg", ".png", ".avif"];
const AUDIO_EXTENSIONS = [".mp3", ".wav", ".ogg"];

function extensionOf(name: string): string {
  return path.extname(name).toLowerCase();
}

function startsWith(bytes: Uint8Array, signature: number[], offset = 0): boolean {
  if (bytes.length < offset + signature.length) return false;
  return signature.every((value, index) => bytes[offset + index] === value);
}

function asciiAt(bytes: Uint8Array, offset: number, text: string): boolean {
  if (bytes.length < offset + text.length) return false;
  for (let index = 0; index < text.length; index += 1) {
    if (bytes[offset + index] !== text.charCodeAt(index)) return false;
  }
  return true;
}

function isPng(bytes: Uint8Array): boolean {
  return startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
}

function isJpeg(bytes: Uint8Array): boolean {
  return startsWith(bytes, [0xff, 0xd8, 0xff]);
}

function isWebp(bytes: Uint8Array): boolean {
  return asciiAt(bytes, 0, "RIFF") && asciiAt(bytes, 8, "WEBP");
}

function isAvif(bytes: Uint8Array): boolean {
  if (!asciiAt(bytes, 4, "ftyp")) return false;
  return asciiAt(bytes, 8, "avif") || asciiAt(bytes, 8, "avis");
}

function isMp3(bytes: Uint8Array): boolean {
  if (asciiAt(bytes, 0, "ID3")) return true;
  return bytes.length >= 2 && bytes[0] === 0xff && (bytes[1] & 0xe0) === 0xe0;
}

function isWav(bytes: Uint8Array): boolean {
  return asciiAt(bytes, 0, "RIFF") && asciiAt(bytes, 8, "WAVE");
}

function isOgg(bytes: Uint8Array): boolean {
  return asciiAt(bytes, 0, "OggS");
}

function isZip(bytes: Uint8Array): boolean {
  if (!startsWith(bytes, [0x50, 0x4b, 0x03, 0x04])) {
    return startsWith(bytes, [0x50, 0x4b, 0x05, 0x06]);
  }
  // A real archive must also close with an End Of Central Directory record.
  for (let index = bytes.length - 22; index >= 0; index -= 1) {
    if (startsWith(bytes, [0x50, 0x4b, 0x05, 0x06], index)) return true;
  }
  return false;
}

function looksLikeExecutable(bytes: Uint8Array): boolean {
  return (
    asciiAt(bytes, 0, "MZ") ||
    startsWith(bytes, [0x7f, 0x45, 0x4c, 0x46]) ||
    startsWith(bytes, [0xcf, 0xfa, 0xed, 0xfe]) ||
    startsWith(bytes, [0xca, 0xfe, 0xba, 0xbe]) ||
    asciiAt(bytes, 0, "#!") ||
    asciiAt(bytes, 0, "<?php") ||
    asciiAt(bytes, 1, "ELF")
  );
}

function describeKind(kind: FileKind): string {
  switch (kind) {
    case "image":
      return "WebP, JPG, PNG o AVIF";
    case "preview":
      return "MP3, WAV u OGG";
    case "waveform":
      return "JSON de picos";
    case "wav":
      return "WAV";
    case "package":
      return "ZIP";
  }
}

function validateSignature(kind: FileKind, fileName: string, bytes: Uint8Array) {
  if (looksLikeExecutable(bytes)) {
    throw new UploadError(
      `«${fileName}» parece un ejecutable o script. Solo se aceptan ${describeKind(kind)}.`,
    );
  }

  const ext = extensionOf(fileName);
  const extensionAllowed =
    kind === "image"
      ? IMAGE_EXTENSIONS.includes(ext)
      : kind === "preview"
        ? AUDIO_EXTENSIONS.includes(ext)
        : kind === "waveform"
          ? ext === ".json"
          : kind === "wav"
            ? ext === ".wav"
            : ext === ".zip";

  if (!extensionAllowed) {
    throw new UploadError(
      `«${fileName}» tiene una extensión no permitida. Usa ${describeKind(kind)}.`,
    );
  }

  const signatureMatches =
    kind === "image"
      ? isPng(bytes) || isJpeg(bytes) || isWebp(bytes) || isAvif(bytes)
      : kind === "preview"
        ? isMp3(bytes) || isWav(bytes) || isOgg(bytes)
        : kind === "wav"
          ? isWav(bytes)
          : kind === "package"
            ? isZip(bytes)
            : true;

  if (!signatureMatches) {
    throw new UploadError(
      `«${fileName}» no es un archivo ${describeKind(kind)} válido (contenido no coincide con la extensión).`,
    );
  }
}

function validateWaveformJson(fileName: string, bytes: Uint8Array) {
  let parsed: unknown;
  try {
    parsed = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw new UploadError(`«${fileName}» no contiene JSON válido.`);
  }

  const isNumberArray = (value: unknown) =>
    Array.isArray(value) &&
    value.length > 0 &&
    value.every((item) => typeof item === "number" && Number.isFinite(item));

  const valid =
    isNumberArray(parsed) ||
    (typeof parsed === "object" &&
      parsed !== null &&
      (isNumberArray((parsed as { peaks?: unknown }).peaks) ||
        isNumberArray((parsed as { data?: unknown }).data)));

  if (!valid) {
    throw new UploadError(
      `«${fileName}» debe ser un array de números o un objeto con «peaks»/«data».`,
    );
  }
}

async function readValidated(
  kind: FileKind,
  file: File,
  maxBytes: number,
): Promise<ArrayBuffer> {
  if (file.size === 0) throw new UploadError("El archivo está vacío.");
  if (file.size > maxBytes) {
    throw new UploadError(
      `«${file.name}» supera el límite de ${Math.round(maxBytes / (1024 * 1024))} MB.`,
    );
  }

  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  validateSignature(kind, file.name, bytes);
  if (kind === "waveform") validateWaveformJson(file.name, bytes);
  return buffer;
}

function resolveWithin(baseDir: string, relative: string): string {
  const target = path.resolve(baseDir, relative);
  const base = baseDir.endsWith(path.sep) ? baseDir : baseDir + path.sep;
  if (target !== baseDir && !target.startsWith(base)) {
    throw new UploadError("Ruta de archivo no válida.");
  }
  return target;
}

async function writeUpload(
  baseDir: string,
  relative: string,
  buffer: ArrayBuffer,
): Promise<void> {
  const target = resolveWithin(baseDir, relative);
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, Buffer.from(buffer));
}

export function getUpload(form: FormData, field: string): File | null {
  const value = form.get(field);
  if (typeof value !== "object" || value === null) return null;
  const file = value as File;
  return file.size > 0 ? file : null;
}

function publicName(slug: string, ext: string): string {
  return `${slug}-${randomBytes(3).toString("hex")}${ext}`;
}

export async function saveCover(slug: string, file: File): Promise<string> {
  const buffer = await readValidated("image", file, MAX_COVER_BYTES);
  const relative = `covers/${publicName(slug, extensionOf(file.name))}`;
  await writeUpload(PUBLIC_STORAGE_DIR, relative, buffer);
  return `/media/${relative}`;
}

export async function savePreview(slug: string, file: File): Promise<string> {
  const buffer = await readValidated("preview", file, MAX_PREVIEW_BYTES);
  const relative = `previews/${publicName(slug, extensionOf(file.name))}`;
  await writeUpload(PUBLIC_STORAGE_DIR, relative, buffer);
  return `/media/${relative}`;
}

export async function saveWaveform(slug: string, file: File): Promise<string> {
  const buffer = await readValidated("waveform", file, MAX_WAVEFORM_BYTES);
  const relative = `waveforms/${publicName(slug, ".json")}`;
  await writeUpload(PUBLIC_STORAGE_DIR, relative, buffer);
  return `/media/${relative}`;
}

export async function savePrivateWav(slug: string, file: File): Promise<string> {
  const buffer = await readValidated("wav", file, MAX_WAV_BYTES);
  const relative = `wav/${publicName(slug, ".wav")}`;
  await writeUpload(PRIVATE_STORAGE_DIR, relative, buffer);
  return relative;
}

export async function savePrivatePackage(
  slug: string,
  file: File,
): Promise<string> {
  const buffer = await readValidated("package", file, MAX_PACKAGE_BYTES);
  const relative = `packages/${publicName(slug, ".zip")}`;
  await writeUpload(PRIVATE_STORAGE_DIR, relative, buffer);
  return relative;
}

export function mediaContentType(filePath: string): string {
  switch (path.extname(filePath).toLowerCase()) {
    case ".webp":
      return "image/webp";
    case ".png":
      return "image/png";
    case ".jpg":
    case ".jpeg":
      return "image/jpeg";
    case ".avif":
      return "image/avif";
    case ".mp3":
      return "audio/mpeg";
    case ".wav":
      return "audio/wav";
    case ".ogg":
      return "audio/ogg";
    case ".json":
      return "application/json";
    default:
      return "application/octet-stream";
  }
}

export function resolvePublicMedia(relative: string): string {
  return resolveWithin(PUBLIC_STORAGE_DIR, relative);
}

export function resolvePrivateMedia(relative: string): string {
  return resolveWithin(PRIVATE_STORAGE_DIR, relative);
}
