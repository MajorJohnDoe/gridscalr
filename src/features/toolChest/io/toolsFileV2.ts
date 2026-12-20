import { LOCAL_LIBRARY_MAX_SETS, isSha256Hex, normalizeSha256 } from "../../../model/assets";
import type { ContentResource, ToolSet } from "../../../model/types";
import { normalizeToolSets } from "../../../io/projectFile/toolChest";
import { sha256Hex } from "../../../io/platform";
import { collectSetsAssetHashes, resourcesForHashes } from "../model/resources";
import {
  countToolsInSets,
  wireToolsAsset,
  type ParsedToolsFile,
  type ToolsFile,
  type ToolsFileManifest,
} from "./toolsFileTypes";
import { TOOLS_FILE_V2_MAX_BYTES_LIMIT } from "./toolsFileTypes";
import { parseContentResource, verifyResourceHash } from "./resourceHash";
import { toolsFileGroupsValid } from "./toolsFileGroups";

/**
 * `.gridscalr-tools` format version 2 (ADR 0019): sets plus a deduplicated,
 * sorted content-addressed asset list, with a SHA-256 manifest over the
 * canonical `{ sets, assets }` payload. Strict parsing rejects unknown shapes,
 * invalid assets and content-hash mismatches; a tampered checksum/manifest
 * still parses so the preview can warn and require explicit trust.
 */

export interface ToolsFileV2Meta {
  exportedWith: string;
  exportedAt: string;
  sourceHome?: "project" | "local";
}

function bytesOf(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}

function v2Payload(sets: readonly ToolSet[], assets: readonly ContentResource[]): string {
  return JSON.stringify({
    sets,
    assets: assets.map((asset) => wireToolsAsset(asset)),
  });
}

/** Serializes a version 2 file; throws deterministic codes on invalid/missing resources. */
export async function serializeToolsFileV2(
  sets: readonly ToolSet[],
  resources: readonly ContentResource[],
  meta: ToolsFileV2Meta,
): Promise<string> {
  const normalized = normalizeToolSets(structuredClone([...sets]));
  const referenced = collectSetsAssetHashes(normalized);
  if (!referenced.length) throw new Error("missingToolResource");
  const byHash = new Map<string, ContentResource>();
  for (const resource of resources) {
    const key = normalizeSha256(resource.sha256);
    if (key && !byHash.has(key)) byHash.set(key, resource);
  }
  const assets = resourcesForHashes(referenced, [...byHash.values()]);
  if (assets.length !== referenced.length) throw new Error("missingToolResource");
  const validated: ContentResource[] = [];
  for (const asset of assets) {
    const parsed = parseContentResource(asset);
    if (!parsed) throw new Error("invalidToolResource");
    if (!(await verifyResourceHash(parsed))) throw new Error("invalidToolResourceHash");
    validated.push(parsed);
  }
  const sorted = [...validated].sort((left, right) => left.sha256.localeCompare(right.sha256));
  const payload = v2Payload(normalized, sorted);
  const payloadBytes = bytesOf(payload);
  const assetHashes = sorted.map((asset) => asset.sha256);
  const assetsBytes = sorted.reduce((total, asset) => total + Math.max(0, asset.byteSize), 0);
  const file: ToolsFile = {
    formatVersion: 2,
    exportedWith: meta.exportedWith,
    exportedAt: meta.exportedAt,
    ...(meta.sourceHome ? { sourceHome: meta.sourceHome } : {}),
    sets: normalized,
    assets: sorted.map((asset) => wireToolsAsset(asset)),
    manifest: {
      checksum: await sha256Hex(payloadBytes),
      bytes: payloadBytes.byteLength,
      toolCount: countToolsInSets(normalized),
      assetHashes,
      assetsBytes,
    },
  };
  const text = `${JSON.stringify(file, null, 2)}\n`;
  if (bytesOf(text).byteLength > TOOLS_FILE_V2_MAX_BYTES_LIMIT) {
    throw new Error("toolsFileTooLarge");
  }
  return text;
}

function readManifest(value: unknown): {
  checksum: string;
  bytes: number;
  toolCount: number;
  assetHashes: string[] | null;
  assetsBytes: number;
} | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const raw = value as Partial<ToolsFileManifest>;
  const checksum = typeof raw.checksum === "string" ? raw.checksum.trim().toLowerCase() : "";
  const bytes =
    typeof raw.bytes === "number" && Number.isFinite(raw.bytes) && raw.bytes >= 0 ? raw.bytes : -1;
  const toolCount =
    typeof raw.toolCount === "number" && Number.isInteger(raw.toolCount) && raw.toolCount >= 0
      ? raw.toolCount
      : -1;
  let assetHashes: string[] | null = null;
  if (Array.isArray(raw.assetHashes) && raw.assetHashes.every(isSha256Hex)) {
    assetHashes = raw.assetHashes.map((hash) => hash.toLowerCase());
  }
  const assetsBytes =
    typeof raw.assetsBytes === "number" && Number.isFinite(raw.assetsBytes) && raw.assetsBytes >= 0
      ? raw.assetsBytes
      : -1;
  return { checksum, bytes, toolCount, assetHashes, assetsBytes };
}

/** Parses a JSON object already known to carry formatVersion 2. */
export async function parseToolsFileV2Object(
  raw: Record<string, unknown>,
  encodedBytes: number,
): Promise<ParsedToolsFile | null> {
  if (encodedBytes > TOOLS_FILE_V2_MAX_BYTES_LIMIT) return null;
  if (!Array.isArray(raw.sets) || !Array.isArray(raw.assets)) return null;
  if (raw.sets.length > LOCAL_LIBRARY_MAX_SETS || raw.assets.length > 10000) return null;
  if (!toolsFileGroupsValid(raw.sets)) return null;
  const sets = normalizeToolSets(raw.sets);
  if (!sets.length) return null;
  const assetByHash = new Map<string, ContentResource>();
  for (const entry of raw.assets) {
    let asset: ContentResource | null;
    try {
      asset = parseContentResource(entry, { strictByteSize: true });
      if (!asset) return null;
      const key = normalizeSha256(asset.sha256);
      if (!key || assetByHash.has(key)) return null;
      if (!(await verifyResourceHash(asset))) return null;
      assetByHash.set(key, asset);
    } catch {
      // A malformed payload must parse to null instead of rejecting import.
      return null;
    }
  }
  const referenced = collectSetsAssetHashes(sets);
  if (!referenced.length) return null;
  if (referenced.length !== assetByHash.size) return null;
  for (const hash of referenced) if (!assetByHash.has(hash)) return null;
  const sorted = [...assetByHash.values()].sort((left, right) =>
    left.sha256.localeCompare(right.sha256),
  );
  const payload = v2Payload(sets, sorted);
  const payloadBytes = bytesOf(payload).byteLength;
  const expectedChecksum = await sha256Hex(bytesOf(payload));
  const manifest = readManifest(raw.manifest);
  if (!manifest) return null;
  const actualHashes = sorted.map((asset) => asset.sha256);
  const actualAssetsBytes = sorted.reduce((total, asset) => total + Math.max(0, asset.byteSize), 0);
  const checksumOk =
    manifest.checksum !== "" &&
    manifest.checksum === expectedChecksum &&
    manifest.bytes === payloadBytes &&
    manifest.toolCount === countToolsInSets(sets) &&
    manifest.assetHashes !== null &&
    manifest.assetHashes.length === actualHashes.length &&
    manifest.assetHashes.every((hash, index) => hash === actualHashes[index]) &&
    manifest.assetsBytes === actualAssetsBytes;
  const file: ToolsFile = {
    formatVersion: 2,
    exportedWith: typeof raw.exportedWith === "string" ? raw.exportedWith : "",
    exportedAt: typeof raw.exportedAt === "string" ? raw.exportedAt : "",
    ...(raw.sourceHome === "project" || raw.sourceHome === "local"
      ? { sourceHome: raw.sourceHome }
      : {}),
    sets,
    assets: sorted.map((asset) => wireToolsAsset(asset)),
    manifest: {
      checksum: manifest.checksum,
      bytes: manifest.bytes >= 0 ? manifest.bytes : 0,
      toolCount: manifest.toolCount >= 0 ? manifest.toolCount : countToolsInSets(sets),
      assetHashes: manifest.assetHashes ?? actualHashes,
      assetsBytes: manifest.assetsBytes >= 0 ? manifest.assetsBytes : actualAssetsBytes,
    },
  };
  return { file, checksumOk, resources: sorted.map((asset) => structuredClone(asset)) };
}

export { parseContentResource };
