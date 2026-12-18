import {
  assetKindForMime,
  assetKindMatchesMime,
  isAssetKind,
  isAssetMime,
  isSha256Hex,
  normalizeSha256,
  type AssetKind,
} from "./assets";
import { validateSvgArtwork } from "./svgArtworkValidation";
import { isMeasurementKind } from "./layers";
import {
  isResourceToolType,
  type ToolChestTool,
  type ToolFieldSetSnapshot,
  type ToolPayload,
  type ToolSelectionSnapshot,
  type ToolSet,
} from "./toolChest";
import type { ProjectIssue } from "./integrity";
import type { Project } from "./types";

/**
 * Schema 31 referential-integrity rules (ADR 0019): content-addressed asset
 * hashes and kinds, normalized SVG artwork, and resource/field-set/selection
 * tool payloads. The validator never mutates or drops data: a malformed or
 * missing resource reference, hash, kind, artwork bound or snapshot reference
 * is reported for the project doctor and preserved.
 */

type Issue = ProjectIssue;

const FIELD_TYPES = new Set([
  "text",
  "number",
  "unitNumber",
  "boolean",
  "date",
  "enum",
  "multiEnum",
]);
const FIELD_SCOPES = new Set(["measurement", "space", "asset", "issue", "inspection", "document"]);
const ITEM_KINDS = new Set([
  "length",
  "area",
  "count",
  "radius",
  "diameter",
  "arc",
  "angle",
  "slope",
  "volume",
  "pen",
  "line",
  "arrow",
  "rect",
  "ellipse",
  "highlight",
  "text",
  "image",
  "cloud",
  "callout",
  "stamp",
  "delta",
  "symbol",
  "textbox",
  "polyline",
  "rail",
]);

function push(
  issues: Issue[],
  severity: "error" | "warning",
  code: string,
  id: string,
  kind: string,
): void {
  issues.push({ severity, code, message: code, entity: { kind, id } });
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isFinitePoint(value: unknown): boolean {
  if (!isObject(value)) return false;
  return (
    typeof value.x === "number" &&
    Number.isFinite(value.x) &&
    typeof value.y === "number" &&
    Number.isFinite(value.y)
  );
}

function asArray<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

function assetKindOf(asset: Record<string, unknown>): AssetKind | null {
  if (isAssetKind(asset.kind)) return asset.kind;
  return assetKindForMime(asset.mime);
}

interface AssetIndex {
  idsByHash: Map<string, string[]>;
  kindsByHash: Map<string, AssetKind[]>;
  hasAnyValidHash: boolean;
}

function buildAssetIndex(project: Project): AssetIndex {
  const idsByHash = new Map<string, string[]>();
  const kindsByHash = new Map<string, AssetKind[]>();
  const assets = isObject(project.assets) ? project.assets : {};
  for (const [id, rawAsset] of Object.entries(assets)) {
    if (!isObject(rawAsset)) continue;
    const hash = normalizeSha256(rawAsset.sha256);
    if (!hash) continue;
    idsByHash.set(hash, [...(idsByHash.get(hash) ?? []), id]);
    const kind = assetKindOf(rawAsset);
    if (kind) kindsByHash.set(hash, [...(kindsByHash.get(hash) ?? []), kind]);
  }
  return { idsByHash, kindsByHash, hasAnyValidHash: idsByHash.size > 0 };
}

function validateAssets(project: Project, issues: Issue[]): void {
  const assets = isObject(project.assets) ? project.assets : {};
  const seenHashes = new Set<string>();
  for (const [id, rawAsset] of Object.entries(assets)) {
    if (!isObject(rawAsset)) continue;
    const rawKind = rawAsset.kind;
    const mime = rawAsset.mime;
    if (rawKind !== undefined && !isAssetKind(rawKind)) {
      push(issues, "warning", "invalidAssetKind", id, "asset");
    }
    if (!isAssetMime(mime)) {
      push(issues, "warning", "invalidAssetMime", id, "asset");
    } else if (isAssetKind(rawKind) && !assetKindMatchesMime(rawKind, mime)) {
      push(issues, "warning", "invalidAssetKind", id, "asset");
    }
    const sha256 = rawAsset.sha256;
    if (sha256 === undefined) {
      push(issues, "warning", "missingAssetHash", id, "asset");
    } else if (!isSha256Hex(sha256)) {
      push(issues, "error", "invalidAssetHash", id, "asset");
    } else {
      const key = sha256.toLowerCase();
      if (seenHashes.has(key)) push(issues, "error", "duplicateAssetHash", id, "asset");
      else seenHashes.add(key);
    }
    const kind = assetKindOf(rawAsset);
    if (kind === "svg") {
      const codes =
        rawAsset.svg === undefined ? ["invalidSvgArtwork"] : validateSvgArtwork(rawAsset.svg);
      if (codes.length) push(issues, "warning", "invalidSvgArtwork", id, "asset");
    } else if (kind !== "rawSvg" && rawAsset.svg !== undefined) {
      // Raw SVG assets never carry artwork; normalization strips a stray `svg`
      // property with repairedRawSvgAsset, so there is no doctor case for it.
      push(issues, "warning", "invalidSvgArtwork", id, "asset");
    }
  }
}

function validateResourceRef(
  tool: ToolChestTool,
  payload: ToolPayload,
  index: AssetIndex,
  issues: Issue[],
): void {
  const hash = payload.assetHash;
  const kind = payload.assetKind;
  const allowed: readonly AssetKind[] =
    tool.type === "svg"
      ? ["svg", "rawSvg"]
      : tool.type === "image"
        ? ["png", "jpeg"]
        : ["png", "jpeg", "svg", "rawSvg"];
  if (hash === undefined && kind === undefined && !isResourceToolType(tool.type)) return;
  const hashValid = typeof hash === "string" && isSha256Hex(hash);
  const kindValid = isAssetKind(kind) && allowed.includes(kind);
  if (!hashValid || !kindValid) {
    push(issues, "warning", "invalidToolResourceRef", tool.id, "tool");
    return;
  }
  const kinds = index.kindsByHash.get((hash as string).toLowerCase()) ?? [];
  if (!kinds.includes(kind as AssetKind)) {
    // Distinguish no asset at all from an asset of the wrong kind.
    if (kinds.length === 0) push(issues, "warning", "missingToolResource", tool.id, "tool");
    else push(issues, "warning", "invalidToolResourceRef", tool.id, "tool");
  }
}

function validateFieldDefinition(value: unknown): string | null {
  if (!isObject(value)) return "definition";
  if (typeof value.id !== "string" || !value.id.trim()) return "definitionId";
  if (typeof value.key !== "string" || !value.key.trim()) return "definitionKey";
  if (typeof value.label !== "string" || !value.label.trim()) return "definitionLabel";
  if (typeof value.type !== "string" || !FIELD_TYPES.has(value.type)) return "definitionType";
  if (typeof value.scope !== "string" || !FIELD_SCOPES.has(value.scope)) return "definitionScope";
  if (typeof value.order !== "number" || !Number.isFinite(value.order)) return "definitionOrder";
  if (value.options !== undefined) {
    if (!Array.isArray(value.options)) return "definitionOptions";
    for (const option of value.options) {
      if (!isObject(option)) return "definitionOptions";
      if (typeof option.id !== "string" || !option.id.trim()) return "definitionOptions";
      if (typeof option.label !== "string" || !option.label.trim()) return "definitionOptions";
    }
  }
  return null;
}

function isCustomValue(value: unknown): boolean {
  return (
    value === null ||
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean" ||
    (Array.isArray(value) && value.every((entry) => typeof entry === "string"))
  );
}

function validateFieldSetSnapshot(
  snapshot: ToolFieldSetSnapshot | undefined,
  toolId: string,
  issues: Issue[],
): void {
  if (!isObject(snapshot)) {
    push(issues, "warning", "invalidToolFieldSet", toolId, "tool");
    return;
  }
  const raw = snapshot as unknown as Record<string, unknown>;
  const bad =
    raw.version !== 1 ||
    typeof raw.name !== "string" ||
    !raw.name.trim() ||
    !Array.isArray(raw.fieldDefinitions) ||
    !Array.isArray(raw.fieldSets) ||
    raw.fieldDefinitions.length > 500 ||
    raw.fieldSets.length > 100 ||
    !isObject(raw.defaults);
  if (bad) {
    push(issues, "warning", "invalidToolFieldSet", toolId, "tool");
    return;
  }
  const definitionIds = new Set<string>();
  let ok = true;
  for (const entry of raw.fieldDefinitions as unknown[]) {
    if (validateFieldDefinition(entry) !== null) {
      ok = false;
      continue;
    }
    const id = (entry as { id: string }).id;
    if (definitionIds.has(id)) ok = false;
    else definitionIds.add(id);
  }
  const setIds = new Set<string>();
  for (const entry of raw.fieldSets as unknown[]) {
    if (!isObject(entry)) {
      ok = false;
      continue;
    }
    if (typeof entry.id !== "string" || !entry.id.trim() || setIds.has(entry.id)) {
      ok = false;
      continue;
    }
    setIds.add(entry.id);
    if (
      typeof entry.name !== "string" ||
      !entry.name.trim() ||
      typeof entry.scope !== "string" ||
      !FIELD_SCOPES.has(entry.scope) ||
      !Array.isArray(entry.fieldIds) ||
      !entry.fieldIds.every((id) => typeof id === "string" && definitionIds.has(id))
    ) {
      ok = false;
    }
  }
  const defaults = raw.defaults as Record<string, unknown>;
  if (Object.keys(defaults).length > 500) ok = false;
  for (const [key, value] of Object.entries(defaults)) {
    if (!definitionIds.has(key) || !isCustomValue(value)) ok = false;
  }
  if (!ok) push(issues, "warning", "invalidToolFieldSet", toolId, "tool");
}

function validateSelectionSnapshot(
  snapshot: ToolSelectionSnapshot | undefined,
  toolId: string,
  index: AssetIndex,
  issues: Issue[],
): void {
  if (!isObject(snapshot)) {
    push(issues, "warning", "invalidToolSelection", toolId, "tool");
    return;
  }
  const raw = snapshot as unknown as Record<string, unknown>;
  if (
    raw.version !== 1 ||
    !isFinitePoint(raw.anchor) ||
    !Array.isArray(raw.items) ||
    raw.items.length < 2 ||
    raw.items.length > 500
  ) {
    push(issues, "warning", "invalidToolSelection", toolId, "tool");
    return;
  }
  let ok = true;
  let layerKind: "measure" | "draw" | null = null;
  for (const entry of raw.items as unknown[]) {
    if (!isObject(entry)) {
      ok = false;
      continue;
    }
    if (typeof entry.kind !== "string" || !ITEM_KINDS.has(entry.kind)) {
      ok = false;
      continue;
    }
    const itemLayerKind = isMeasurementKind(entry.kind as never) ? "measure" : "draw";
    if (layerKind && layerKind !== itemLayerKind) ok = false;
    else layerKind = itemLayerKind;
    if (
      !Array.isArray(entry.points) ||
      entry.points.length === 0 ||
      entry.points.length > 500 ||
      !entry.points.every(isFinitePoint)
    ) {
      ok = false;
      continue;
    }
    const hash = entry.assetHash;
    const kind = entry.assetKind;
    if (entry.kind === "image") {
      if (
        (entry.points as unknown[]).length < 2 ||
        typeof hash !== "string" ||
        !isSha256Hex(hash) ||
        !isAssetKind(kind)
      ) {
        ok = false;
        continue;
      }
      const key = hash.toLowerCase();
      const kinds = index.kindsByHash.get(key) ?? [];
      if (!kinds.length) {
        push(issues, "warning", "missingToolResource", toolId, "tool");
        ok = false;
        continue;
      }
      if (!kinds.includes(kind)) {
        push(issues, "warning", "invalidToolResourceRef", toolId, "tool");
        ok = false;
        continue;
      }
    } else if (hash !== undefined || kind !== undefined) {
      if (typeof hash !== "string" || !isSha256Hex(hash) || !isAssetKind(kind)) ok = false;
    }
  }
  if (!ok) push(issues, "warning", "invalidToolSelection", toolId, "tool");
}

function validateTool(tool: ToolChestTool, index: AssetIndex, issues: Issue[]): void {
  if (!tool || typeof tool.id !== "string" || !tool.id) return;
  const payload = (tool.payload ?? {}) as ToolPayload;
  if (
    isResourceToolType(tool.type) ||
    payload.assetHash !== undefined ||
    payload.assetKind !== undefined
  ) {
    validateResourceRef(tool, payload, index, issues);
  }
  if (tool.type === "fieldSet") {
    validateFieldSetSnapshot(payload.fieldSet, tool.id, issues);
  }
  if (tool.type === "selection") {
    validateSelectionSnapshot(payload.selection, tool.id, index, issues);
  }
  if (tool.type === "image" || tool.type === "svg") {
    for (const field of [payload.widthPt, payload.heightPt]) {
      if (
        field !== undefined &&
        (typeof field !== "number" || !Number.isFinite(field) || field <= 0)
      ) {
        push(issues, "warning", "invalidToolResourceRef", tool.id, "tool");
      }
    }
    if (
      payload.imageMode !== undefined &&
      payload.imageMode !== "background" &&
      payload.imageMode !== "annotation"
    ) {
      push(issues, "warning", "invalidToolResourceRef", tool.id, "tool");
    }
  }
}

/** All schema 31 rules. Absence of assets or tool chest is never an issue. */
export function validateSchema31(project: Project): ProjectIssue[] {
  const issues: Issue[] = [];
  validateAssets(project, issues);
  const index = buildAssetIndex(project);
  const chest = project.toolChest as { sets?: unknown } | undefined;
  for (const set of asArray<ToolSet>(chest?.sets)) {
    if (!set || typeof set.id !== "string" || !set.id) continue;
    for (const tool of asArray<ToolChestTool>(set.tools)) {
      validateTool(tool, index, issues);
    }
  }
  return issues;
}
