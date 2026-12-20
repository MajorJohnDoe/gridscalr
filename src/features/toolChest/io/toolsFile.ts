import {
  TOOLS_FILE_V1_MAX_BYTES,
  TOOLS_FILE_V2_MAX_BYTES as V2_MAX_BYTES,
} from "../../../model/assets";
import { sha256Hex } from "../../../io/platform";
import { normalizeToolSets } from "../../../io/projectFile/toolChest";
import type { ContentResource, ToolSet } from "../../../model/types";
import { collectSetsAssetHashes, inspectSetResourceReferences } from "../model/resources";
import {
  countToolsInSets,
  TOOLS_FILE_FORMAT_VERSION,
  TOOLS_FILE_FORMAT_VERSION_V2,
  TOOLS_FILE_MAX_BYTES,
  type ParsedToolsFile,
  type ToolsFile,
  type ToolsFileManifest,
} from "./toolsFileTypes";
import { parseToolsFileV2Object, serializeToolsFileV2 } from "./toolsFileV2";
import { toolsFileGroupsValid } from "./toolsFileGroups";

export { TOOLS_FILE_FORMAT_VERSION, TOOLS_FILE_FORMAT_VERSION_V2, TOOLS_FILE_MAX_BYTES };
export type { ParsedToolsFile, ToolsFile, ToolsFileManifest } from "./toolsFileTypes";

export const TOOLS_FILE_V2_MAX_BYTES = V2_MAX_BYTES;

/**
 * `.gridscalr-tools` per-set exchange files (ADR 0018, ADR 0019): version 1
 * is the resource-free JSON shape with a SHA-256 manifest over the sets
 * payload; version 2 adds content-addressed assets when a tool references a
 * resource. Export writes a new file and never changes the source set;
 * import parses strictly (size cap, known version, asset structure/hashes,
 * checksum) and copies into the chosen home — the source file is opened
 * read-only and never modified, renamed or deleted. Template references do not
 * travel in the file.
 */

function countTools(sets: readonly ToolSet[]): number {
  return countToolsInSets(sets);
}

function payloadOf(sets: readonly ToolSet[]): string {
  return JSON.stringify({ sets });
}

function hasOwn(value: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(value, key);
}

/** Raw v1 guard: any resource-bearing tool type or resource field is invalid. */
function rawSetsHaveResourceReferences(value: unknown): boolean {
  if (!Array.isArray(value)) return false;
  for (const set of value) {
    if (typeof set !== "object" || set === null) continue;
    const tools = (set as { tools?: unknown }).tools;
    if (!Array.isArray(tools)) continue;
    for (const tool of tools) {
      if (typeof tool !== "object" || tool === null) continue;
      const rawTool = tool as { type?: unknown; payload?: unknown };
      if (rawTool.type === "image" || rawTool.type === "svg") return true;
      if (typeof rawTool.payload !== "object" || rawTool.payload === null) continue;
      const payload = rawTool.payload as { selection?: unknown };
      if (hasOwn(payload, "assetHash") || hasOwn(payload, "assetKind")) return true;
      if (typeof payload.selection !== "object" || payload.selection === null) continue;
      const items = (payload.selection as { items?: unknown }).items;
      if (!Array.isArray(items)) continue;
      for (const item of items) {
        if (typeof item !== "object" || item === null) continue;
        if (
          (item as { kind?: unknown }).kind === "image" ||
          hasOwn(item, "assetHash") ||
          hasOwn(item, "assetKind")
        ) {
          return true;
        }
      }
    }
  }
  return false;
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

export interface SerializeToolsOptions {
  exportedWith: string;
  exportedAt: string;
  sourceHome?: "project" | "local";
  /** Content-addressed resources available for referenced tool assets. */
  resources?: readonly ContentResource[];
}

/**
 * Serializes sets (template references stripped by the caller via the copy
 * plan) into a `.gridscalr-tools` body. Resource-free sets use version 1;
 * sets referencing a resource use version 2 with only those resources. The
 * source sets are not mutated.
 */
export async function serializeToolsFile(
  sets: readonly ToolSet[],
  options: SerializeToolsOptions,
): Promise<string> {
  // Normalize first so the checksum is computed over exactly the objects a
  // later parse rebuilds — key order is then stable across the round trip.
  const rawHasReferences = rawSetsHaveResourceReferences(sets);
  const normalized = normalizeToolSets(structuredClone(sets));
  const inspection = inspectSetResourceReferences(normalized);
  if (inspection.malformed || (rawHasReferences && !inspection.hasResourceReferences)) {
    throw new Error("invalidToolResource");
  }
  if (collectSetsAssetHashes(normalized).length > 0) {
    return serializeToolsFileV2(normalized, options.resources ?? [], {
      exportedWith: options.exportedWith,
      exportedAt: options.exportedAt,
      ...(options.sourceHome ? { sourceHome: options.sourceHome } : {}),
    });
  }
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

function parseV1Object(raw: Record<string, unknown>, bytes: number): ParsedToolsFile | null {
  if (bytes > TOOLS_FILE_V1_MAX_BYTES) return null;
  if (raw.assets !== undefined || raw.resources !== undefined) return null;
  if (!toolsFileGroupsValid(raw.sets)) return null;
  if (rawSetsHaveResourceReferences(raw.sets)) return null;
  const sets = normalizeToolSets(raw.sets);
  if (!sets.length) return null;
  if (inspectSetResourceReferences(sets).hasResourceReferences) return null;
  const manifest = raw.manifest as Partial<ToolsFileManifest> | undefined;
  const checksum = typeof manifest?.checksum === "string" ? manifest.checksum : "";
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
    // Computed below once; kept async through the wrapper.
    checksumOk: false,
    resources: [],
  };
}

/**
 * Parses and strictly validates a tools-file body. Supports format versions 1
 * and 2; returns null for anything that is not a usable file within its size
 * cap or with invalid asset data. A checksum or manifest mismatch still parses
 * but reports `checksumOk: false` for the preview's explicit trust decision.
 */
export async function parseToolsFile(text: string): Promise<ParsedToolsFile | null> {
  const bytes = new TextEncoder().encode(text).byteLength;
  if (bytes > TOOLS_FILE_V2_MAX_BYTES) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
  const raw = parsed as Record<string, unknown>;
  if (raw.formatVersion === TOOLS_FILE_FORMAT_VERSION_V2) {
    try {
      return await parseToolsFileV2Object(raw, bytes);
    } catch {
      return null;
    }
  }
  if (raw.formatVersion !== TOOLS_FILE_FORMAT_VERSION) return null;
  const result = parseV1Object(raw, bytes);
  if (!result) return null;
  const payload = payloadOf(result.file.sets);
  const expected = await sha256Hex(new TextEncoder().encode(payload));
  const checksum = result.file.manifest.checksum;
  return {
    ...result,
    checksumOk: checksum !== "" && checksum.toLowerCase() === expected.toLowerCase(),
  };
}
