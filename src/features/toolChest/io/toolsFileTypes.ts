import { TOOLS_FILE_V1_MAX_BYTES, TOOLS_FILE_V2_MAX_BYTES } from "../../../model/assets";
import type { ContentResource, ToolSet } from "../../../model/types";

/**
 * Shared `.gridscalr-tools` exchange shapes (ADR 0019). Version 1 carries
 * resource-free sets; version 2 adds a content-addressed asset list when any
 * tool references a resource and remains readable for v1 files.
 */

export const TOOLS_FILE_FORMAT_VERSION = 1 as const;
export const TOOLS_FILE_FORMAT_VERSION_V2 = 2 as const;
export const TOOLS_FILE_MAX_BYTES = TOOLS_FILE_V1_MAX_BYTES;
export const TOOLS_FILE_V2_MAX_BYTES_LIMIT = TOOLS_FILE_V2_MAX_BYTES;

export interface ToolsFileManifest {
  checksum: string;
  bytes: number;
  toolCount: number;
  /** Version 2: sorted content hashes of the assets list. */
  assetHashes?: string[];
  /** Version 2: sum of asset byteSize values. */
  assetsBytes?: number;
}

export interface ToolsFile {
  formatVersion: 1 | 2;
  exportedWith: string;
  exportedAt: string;
  /** Origin home when known; used only for the copy's `copiedFrom` provenance. */
  sourceHome?: "project" | "local";
  sets: ToolSet[];
  /** Version 2 content-addressed resources, sorted by hash. */
  assets?: ContentResource[];
  manifest: ToolsFileManifest;
}

export interface ParsedToolsFile {
  file: ToolsFile;
  /** False when the stored checksum or asset manifest does not match the payload. */
  checksumOk: boolean;
  /** Resources the caller can merge into the destination home (empty for v1). */
  resources: ContentResource[];
}

export function countToolsInSets(sets: readonly ToolSet[]): number {
  return sets.reduce((total, set) => total + set.tools.length, 0);
}

/** Wire form with fixed key order so canonical JSON and checksums are stable. */
export function wireToolsAsset(resource: ContentResource): ContentResource {
  const wire: ContentResource = {
    sha256: resource.sha256,
    kind: resource.kind,
    mime: resource.mime,
    name: resource.name,
    width: resource.width,
    height: resource.height,
    byteSize: resource.byteSize,
  };
  if (resource.kind === "svg") {
    if (resource.svg) wire.svg = structuredClone(resource.svg);
  } else {
    // Raster data URLs and schema 33 rawSvg data URLs travel in `data`; a
    // rawSvg wire record never carries an `svg` artwork property.
    wire.data = resource.data ?? "";
  }
  return wire;
}
