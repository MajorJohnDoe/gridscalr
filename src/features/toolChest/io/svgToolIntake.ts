import { readFileBytes } from "../../../io/platform";
import { SVG_MAX_BYTES, type SvgArtwork } from "../../../model/svgArtwork";
import { sanitizeSvgBytes } from "../../../model/svgSanitize";
import type { ContentResource } from "../../../model/types";
import { contentResourceFromSvg } from "./resourceHash";

/**
 * Phase 2C SVG tool intake (ADR 0020). Reads the source file once, enforces
 * the 2 MiB raw limit before parsing, sanitizes through the strict allowlist
 * and hashes the canonical normalized artwork. Source files are never
 * referenced, copied verbatim or modified; no raw markup is stored.
 */

export interface SvgToolInput {
  name: string;
  /** Native path when an OS drop handed us a file without a browser File. */
  path?: string | null;
  file?: File | Blob;
}

export type SvgToolIntakeResult =
  | { ok: true; resource: ContentResource; artwork: SvgArtwork }
  | { ok: false; code: string; detail?: string };

function extensionIsSvg(name: string): boolean {
  return /\.svg$/i.test(name.trim());
}

function mimeIsSvg(file: File | Blob): boolean {
  const type = "type" in file && typeof file.type === "string" ? file.type.toLowerCase() : "";
  return type === "image/svg+xml" || type === "image/svg";
}

export function isSvgToolInputSupported(input: SvgToolInput): boolean {
  if (input.file) return extensionIsSvg(input.name) || mimeIsSvg(input.file);
  return extensionIsSvg(input.name);
}

/** Trims a picked/dropped SVG name to a safe leaf with a default and cap. */
export function normalizeSvgToolName(name: string): string {
  const leaf = name.split(/[\\/]/).pop()?.trim() ?? "";
  return (leaf || "Artwork.svg").slice(0, 260);
}

export type SvgToolReadResult =
  | { ok: true; bytes: Uint8Array }
  | { ok: false; code: "unsupportedFile" | "tooLarge" | "readFailed" };

/**
 * Reads one picked/dropped SVG source file once, enforcing the shared 2 MiB
 * raw limit before parsing. Callers pass the returned bytes to both the strict
 * sanitizer and, only after explicit confirmation, the raw fallback intake.
 */
export async function readSvgToolInput(input: SvgToolInput): Promise<SvgToolReadResult> {
  if (!isSvgToolInputSupported(input)) return { ok: false, code: "unsupportedFile" };
  if (input.file && input.file.size > SVG_MAX_BYTES) return { ok: false, code: "tooLarge" };
  try {
    let bytes: Uint8Array;
    if (input.file) bytes = new Uint8Array(await input.file.arrayBuffer());
    else if (input.path) bytes = new Uint8Array(await readFileBytes(input.path));
    else return { ok: false, code: "readFailed" };
    if (bytes.byteLength > SVG_MAX_BYTES) return { ok: false, code: "tooLarge" };
    return { ok: true, bytes };
  } catch {
    return { ok: false, code: "readFailed" };
  }
}

/** Sanitizes already-read bytes into a content-addressed normalized SVG resource. */
export async function ingestSvgToolBytes(
  input: SvgToolInput,
  bytes: Uint8Array,
): Promise<SvgToolIntakeResult> {
  if (!isSvgToolInputSupported(input)) return { ok: false, code: "unsupportedFile" };
  if (bytes.byteLength > SVG_MAX_BYTES) return { ok: false, code: "tooLarge" };
  const sanitized = sanitizeSvgBytes(bytes);
  if (!sanitized.ok) {
    return {
      ok: false,
      code: sanitized.code,
      ...(sanitized.detail ? { detail: sanitized.detail } : {}),
    };
  }
  try {
    const resource = await contentResourceFromSvg({
      name: normalizeSvgToolName(input.name),
      artwork: sanitized.artwork,
    });
    return { ok: true, resource, artwork: sanitized.artwork };
  } catch {
    return { ok: false, code: "canonicalTooLarge" };
  }
}

/** Ingests one dropped or picked `.svg` into a content-addressed resource. */
export async function ingestSvgToolInput(input: SvgToolInput): Promise<SvgToolIntakeResult> {
  const read = await readSvgToolInput(input);
  if (!read.ok) return { ok: false, code: read.code };
  return ingestSvgToolBytes(input, read.bytes);
}
