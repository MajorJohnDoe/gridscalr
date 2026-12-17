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

function supportedInput(input: SvgToolInput): boolean {
  if (input.file) return extensionIsSvg(input.name) || mimeIsSvg(input.file);
  return extensionIsSvg(input.name);
}

function safeName(name: string): string {
  const leaf = name.split(/[\\/]/).pop()?.trim() ?? "";
  return (leaf || "Artwork.svg").slice(0, 260);
}

async function loadBytes(input: SvgToolInput): Promise<Uint8Array | null> {
  try {
    if (input.file) {
      if (input.file.size > SVG_MAX_BYTES) return null;
      return new Uint8Array(await input.file.arrayBuffer());
    }
    if (!input.path) return null;
    return new Uint8Array(await readFileBytes(input.path));
  } catch {
    return null;
  }
}

/** Ingests one dropped or picked `.svg` into a content-addressed resource. */
export async function ingestSvgToolInput(input: SvgToolInput): Promise<SvgToolIntakeResult> {
  if (!supportedInput(input)) {
    return { ok: false, code: "unsupportedFile" };
  }
  if (input.file && input.file.size > SVG_MAX_BYTES) {
    return { ok: false, code: "tooLarge" };
  }
  const bytes = await loadBytes(input);
  if (!bytes) return { ok: false, code: "readFailed" };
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
      name: safeName(input.name),
      artwork: sanitized.artwork,
    });
    return { ok: true, resource, artwork: sanitized.artwork };
  } catch {
    return { ok: false, code: "canonicalTooLarge" };
  }
}
