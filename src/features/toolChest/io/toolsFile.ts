import { sha256Hex } from "../../../io/platform";
import { normalizeToolSets } from "../../../io/projectFile/toolChest";
import type { ToolSet } from "../../../model/types";

/**
 * `.gridscalr-tools` per-set exchange files (ADR 0018): versioned JSON with
 * a SHA-256 manifest over the sets payload. Export writes a new file and
 * never changes the source set; import parses strictly (size cap, known
 * format version, checksum) and copies into the chosen home — the source
 * file is opened read-only and never modified, renamed or deleted, wherever
 * it lives. Template references do not travel in the file.
 */

export const TOOLS_FILE_FORMAT_VERSION = 1;
export const TOOLS_FILE_MAX_BYTES = 20 * 1024 * 1024;

export interface ToolsFileManifest {
  checksum: string;
  bytes: number;
  toolCount: number;
}

export interface ToolsFile {
  formatVersion: typeof TOOLS_FILE_FORMAT_VERSION;
  exportedWith: string;
  exportedAt: string;
  /** Origin home when known; used only for the copy's `copiedFrom` provenance. */
  sourceHome?: "project" | "local";
  sets: ToolSet[];
  manifest: ToolsFileManifest;
}

export interface ParsedToolsFile {
  file: ToolsFile;
  /** False when the stored checksum does not match the payload. */
  checksumOk: boolean;
}

function countTools(sets: readonly ToolSet[]): number {
  return sets.reduce((total, set) => total + set.tools.length, 0);
}

function payloadOf(sets: readonly ToolSet[]): string {
  return JSON.stringify({ sets });
}

/** Approximate serialized size for package-size estimates (no hashing). */
export function toolsFileApproxBytes(sets: readonly ToolSet[]): number {
  return new TextEncoder().encode(payloadOf(sets)).byteLength;
}

export function toolSetApproxBytes(set: ToolSet): number {
  return toolsFileApproxBytes([set]);
}

export interface ToolSetExportSummary {
  /** The set as it is written to a `.gridscalr-tools` file (refs stripped). */
  set: ToolSet;
  toolCount: number;
  skippedTemplateRefs: number;
}

/** Template references never travel in a tools file; count what is skipped. */
export function toolSetForExport(set: ToolSet): ToolSetExportSummary {
  const copy = structuredClone(set);
  const skippedTemplateRefs = copy.tools.filter((tool) => tool.type === "templateRef").length;
  copy.tools = copy.tools.filter((tool) => tool.type !== "templateRef");
  return { set: copy, toolCount: copy.tools.length, skippedTemplateRefs };
}

/** A filesystem-safe suggested file name for one set. */
export function suggestedToolsFileName(setName: string): string {
  const slug =
    setName
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "tool-set";
  return `${slug}.gridscalr-tools`;
}

/**
 * Serializes sets (template references stripped by the caller via the copy
 * plan) into a `.gridscalr-tools` body. The source sets are not mutated.
 */
export async function serializeToolsFile(
  sets: readonly ToolSet[],
  options: { exportedWith: string; exportedAt: string; sourceHome?: "project" | "local" },
): Promise<string> {
  // Normalize first so the checksum is computed over exactly the objects a
  // later parse rebuilds — key order is then stable across the round trip.
  const normalized = normalizeToolSets(structuredClone(sets));
  const payload = payloadOf(normalized);
  const bytes = new TextEncoder().encode(payload).byteLength;
  const file: ToolsFile = {
    formatVersion: TOOLS_FILE_FORMAT_VERSION,
    exportedWith: options.exportedWith,
    exportedAt: options.exportedAt,
    ...(options.sourceHome ? { sourceHome: options.sourceHome } : {}),
    sets: normalized,
    manifest: {
      checksum: await sha256Hex(new TextEncoder().encode(payload)),
      bytes,
      toolCount: countTools(normalized),
    },
  };
  return `${JSON.stringify(file, null, 2)}\n`;
}

/**
 * Parses and strictly validates a tools-file body. Returns null for anything
 * that is not a usable format-version-1 file within the size cap; a checksum
 * mismatch still parses but reports `checksumOk: false` for the preview.
 */
export async function parseToolsFile(text: string): Promise<ParsedToolsFile | null> {
  if (new TextEncoder().encode(text).byteLength > TOOLS_FILE_MAX_BYTES) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
  const raw = parsed as Partial<ToolsFile>;
  if (raw.formatVersion !== TOOLS_FILE_FORMAT_VERSION) return null;
  const sets = normalizeToolSets(raw.sets);
  if (!sets.length) return null;
  const manifest = raw.manifest as Partial<ToolsFileManifest> | undefined;
  const checksum = typeof manifest?.checksum === "string" ? manifest.checksum : "";
  const expected = await sha256Hex(new TextEncoder().encode(payloadOf(sets)));
  const checksumOk = checksum !== "" && checksum.toLowerCase() === expected.toLowerCase();
  return {
    file: {
      formatVersion: TOOLS_FILE_FORMAT_VERSION,
      exportedWith: typeof raw.exportedWith === "string" ? raw.exportedWith : "",
      exportedAt: typeof raw.exportedAt === "string" ? raw.exportedAt : "",
      ...(raw.sourceHome === "project" || raw.sourceHome === "local"
        ? { sourceHome: raw.sourceHome }
        : {}),
      sets,
      manifest: {
        checksum,
        bytes: typeof manifest?.bytes === "number" ? manifest.bytes : 0,
        toolCount: typeof manifest?.toolCount === "number" ? manifest.toolCount : countTools(sets),
      },
    },
    checksumOk,
  };
}
