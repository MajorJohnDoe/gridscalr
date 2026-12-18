import { isAssetKind, isSha256Hex, normalizeSha256, type AssetKind } from "../../../model/assets";
import { itemSelectionBounds } from "../../../model/geometry";
import { isMeasurementKind, itemIsVisible, layerVisibleOnPage } from "../../../model/layers";
import { buildLayerHierarchy } from "../../../model/layerHierarchy";
import { resolveSelection } from "../../../model/selection";
import type {
  ContentResource,
  LayerKind,
  MarkupItem,
  Project,
  SelectionRef,
  ToolChestTool,
  ToolSelectionItem,
  ToolSelectionSnapshot,
} from "../../../model/types";
import { itemTemplateOf } from "./fromItem";
import { imageResourceFromAsset, isUsableImageResource } from "./imageTool";
import { isUsableRawSvgResource, rawSvgResourceFromAsset } from "./rawSvgTool";
import { isUsableSvgResource, svgResourceFromAsset } from "./svgTool";
import { templateNeedsUser } from "./tokens";

/**
 * Phase 2E selection/composition tool model. A snapshot is a deterministic,
 * by-value composition of two or more same-page, same-layer-kind items with a
 * bounds-origin anchor. It stores content hashes for image/SVG items and
 * never item/page ids, timestamps or asset data URLs. Pure values only.
 */
export type SelectionSnapshotProblem =
  | "empty"
  | "tooFew"
  | "hidden"
  | "schedule"
  | "unsupported"
  | "crossPage"
  | "mixedKinds"
  | "missingResource"
  | "invalidResource";
export interface SelectionComposition {
  snapshot: ToolSelectionSnapshot;
  layerKind: LayerKind;
  pageId: string;
  resources: ContentResource[];
  counts: Record<string, number>;
}
export type SelectionCompositionResult =
  | { ok: true; composition: SelectionComposition }
  | { ok: false; problem: SelectionSnapshotProblem };
export interface SelectionAnalysisOptions {
  /** Resources resolved asynchronously for legacy hashless assets, keyed by asset id. */
  resolvedResources?: ReadonlyMap<string, ContentResource>;
  /** Asset ids that exist in the project but could not be read as a usable resource. */
  invalidAssetIds?: ReadonlySet<string>;
}
const SNAPSHOT_MAX_ITEMS = 500;
const POINT_MAX_ITEMS = 500;
function finitePoint(value: unknown): value is { x: number; y: number } {
  if (typeof value !== "object" || value === null) return false;
  const point = value as { x?: unknown; y?: unknown };
  return (
    typeof point.x === "number" &&
    Number.isFinite(point.x) &&
    typeof point.y === "number" &&
    Number.isFinite(point.y)
  );
}
const DRAW_KINDS = new Set(
  "pen line arrow rect ellipse highlight text image cloud callout stamp delta symbol textbox polyline rail".split(
    " ",
  ),
);
function isSupportedKind(kind: unknown): boolean {
  return (
    typeof kind === "string" &&
    (isMeasurementKind(kind as MarkupItem["kind"]) || DRAW_KINDS.has(kind))
  );
}
function isRawSvgAsset(asset: { kind?: string } | undefined): boolean {
  return asset?.kind === "rawSvg";
}
function isNormalizedSvgAsset(asset: { mime?: string; kind?: string } | undefined): boolean {
  return Boolean(
    asset && (asset.kind === "svg" || (asset.kind === undefined && asset.mime === "image/svg+xml")),
  );
}
function usableResource(resource: ContentResource): boolean {
  if (resource.kind === "rawSvg") return isUsableRawSvgResource(resource);
  if (resource.kind === "svg") return isUsableSvgResource(resource);
  return isUsableImageResource(resource);
}
function resourceForItem(project: Project, item: MarkupItem): ContentResource | null {
  if (item.kind !== "image" || !item.image) return null;
  const asset = project.assets?.[item.image.assetId];
  if (!asset) return null;
  const resource = isRawSvgAsset(asset)
    ? rawSvgResourceFromAsset(asset)
    : isNormalizedSvgAsset(asset)
      ? svgResourceFromAsset(asset)
      : imageResourceFromAsset(asset);
  if (!resource) return null;
  if (!normalizeSha256(resource.sha256)) return null;
  return usableResource(resource) ? resource : null;
}
function sortKey(bounds: ReturnType<typeof itemSelectionBounds>, item: ToolSelectionItem): string {
  return `${bounds.min.x}|${bounds.min.y}|${bounds.max.x}|${bounds.max.y}|${item.kind}|${JSON.stringify(item)}`;
}
/**
 * Analyzes the current selection as a composition without mutating anything.
 * Returns a deterministic snapshot (sorted items, bounds-origin anchor) and the
 * content-addressed resources referenced by image/SVG items.
 */
export function analyzeSelectionComposition(
  project: Project,
  refs: readonly SelectionRef[],
  options: SelectionAnalysisOptions = {},
): SelectionCompositionResult {
  const resolved = resolveSelection(project, [...refs]);
  if (!resolved.length) return { ok: false, problem: "empty" };
  if (resolved.length < 2) return { ok: false, problem: "tooFew" };
  const hierarchy = buildLayerHierarchy(project.layers);
  for (const entry of resolved) {
    if (
      !itemIsVisible(entry.item, entry.layer, hierarchy) ||
      !layerVisibleOnPage(entry.layer, entry.item.pageId, hierarchy)
    ) {
      return { ok: false, problem: "hidden" };
    }
  }
  if (resolved.some((entry) => entry.item.kind === "schedule")) {
    return { ok: false, problem: "schedule" };
  }
  for (const entry of resolved) {
    const item = entry.item;
    if (
      !isSupportedKind(item.kind) ||
      !Array.isArray(item.points) ||
      item.points.length === 0 ||
      item.points.length > POINT_MAX_ITEMS ||
      !item.points.every(finitePoint)
    ) {
      return { ok: false, problem: "unsupported" };
    }
  }
  const pageId = resolved[0].item.pageId;
  if (resolved.some((entry) => entry.item.pageId !== pageId)) {
    return { ok: false, problem: "crossPage" };
  }
  const layers = new Set(resolved.map((entry) => entry.layer.kind));
  const itemKinds = new Set(
    resolved.map((entry) => (isMeasurementKind(entry.item.kind) ? "measure" : "draw")),
  );
  const layerKind = resolved[0].layer.kind;
  if (layers.size > 1 || itemKinds.size > 1 || !itemKinds.has(layerKind)) {
    return { ok: false, problem: "mixedKinds" };
  }
  const resources = new Map<string, ContentResource>();
  const entries: Array<{
    item: ToolSelectionItem;
    bounds: ReturnType<typeof itemSelectionBounds>;
  }> = [];
  const counts: Record<string, number> = {};
  for (const entry of resolved) {
    const template = itemTemplateOf(entry.item) as ToolSelectionItem;
    delete (template as { visible?: boolean }).visible;
    delete (template as { locked?: boolean }).locked;
    if (entry.item.kind === "image") {
      const assetId = entry.item.image?.assetId;
      if (assetId && options.invalidAssetIds?.has(assetId)) {
        return { ok: false, problem: "invalidResource" };
      }
      const resource =
        (assetId ? options.resolvedResources?.get(assetId) : undefined) ??
        resourceForItem(project, entry.item);
      if (!resource) return { ok: false, problem: "missingResource" };
      const hash = normalizeSha256(resource.sha256) as string;
      template.assetHash = hash;
      template.assetKind = resource.kind;
      if (!resources.has(hash)) resources.set(hash, structuredClone(resource));
    }
    counts[entry.item.kind] = (counts[entry.item.kind] ?? 0) + 1;
    entries.push({ item: template, bounds: itemSelectionBounds(entry.item) });
  }
  let minX = Infinity;
  let minY = Infinity;
  for (const entry of entries) {
    minX = Math.min(minX, entry.bounds.min.x);
    minY = Math.min(minY, entry.bounds.min.y);
  }
  if (!Number.isFinite(minX) || !Number.isFinite(minY)) {
    return { ok: false, problem: "unsupported" };
  }
  entries.sort((left, right) => {
    const a = sortKey(left.bounds, left.item);
    const b = sortKey(right.bounds, right.item);
    return a < b ? -1 : a > b ? 1 : 0;
  });
  const snapshot: ToolSelectionSnapshot = {
    version: 1,
    anchor: { x: minX, y: minY },
    items: entries.map((entry) => structuredClone(entry.item)),
  };
  return {
    ok: true,
    composition: {
      snapshot,
      layerKind,
      pageId,
      resources: [...resources.values()].sort((left, right) =>
        left.sha256.localeCompare(right.sha256),
      ),
      counts,
    },
  };
}
/** Builds a copy-only selection tool carrying an independent snapshot copy. */
export function buildSelectionTool(
  snapshot: ToolSelectionSnapshot,
  options: { id: string; name: string; now: string; tags?: readonly string[]; favorite?: boolean },
): ToolChestTool | null {
  const name = options.name.replace(/\s+/g, " ").trim().slice(0, 120);
  if (!name || !isValidSelectionSnapshot(snapshot)) return null;
  return {
    id: options.id,
    name,
    type: "selection",
    mode: "copy",
    payload: { selection: structuredClone(snapshot) },
    tags: [...(options.tags ?? [])],
    favorite: options.favorite ?? false,
    createdAt: options.now,
    updatedAt: options.now,
  };
}

/** Structural validation shared by placement and tile summaries. */
export function isValidSelectionSnapshot(value: unknown): value is ToolSelectionSnapshot {
  if (typeof value !== "object" || value === null) return false;
  const raw = value as Partial<ToolSelectionSnapshot>;
  if (raw.version !== 1 || !finitePoint(raw.anchor)) return false;
  if (!Array.isArray(raw.items) || raw.items.length < 2 || raw.items.length > SNAPSHOT_MAX_ITEMS) {
    return false;
  }
  let layerKind: LayerKind | null = null;
  for (const entry of raw.items) {
    if (typeof entry !== "object" || entry === null) return false;
    const item = entry as Partial<ToolSelectionItem>;
    if (!isSupportedKind(item.kind)) return false;
    if (
      !Array.isArray(item.points) ||
      item.points.length === 0 ||
      item.points.length > POINT_MAX_ITEMS ||
      !item.points.every(finitePoint)
    ) {
      return false;
    }
    if (item.kind === "image") {
      if (item.points.length < 2) return false;
      if (typeof item.assetHash !== "string" || !isSha256Hex(item.assetHash)) return false;
      if (!isAssetKind(item.assetKind)) return false;
    }
    const kind = isMeasurementKind(item.kind as MarkupItem["kind"]) ? "measure" : "draw";
    if (layerKind && layerKind !== kind) return false;
    layerKind = kind;
  }
  return layerKind !== null;
}

/** Layer kind of a structurally valid composition snapshot, else null. */
export function selectionSnapshotLayerKind(
  snapshot: ToolSelectionSnapshot | undefined,
): LayerKind | null {
  if (!isValidSelectionSnapshot(snapshot)) return null;
  return isMeasurementKind(snapshot.items[0].kind) ? "measure" : "draw";
}

/** Tile summary: composition kind and item count; null for an invalid snapshot. */
export function selectionToolSummary(
  tool: ToolChestTool,
): { count: number; layerKind: LayerKind } | null {
  if (tool.type !== "selection") return null;
  const snapshot = tool.payload?.selection;
  const layerKind = selectionSnapshotLayerKind(snapshot);
  if (!layerKind || !snapshot) return null;
  return { count: snapshot.items.length, layerKind };
}

/** True when any item in the snapshot carries a `{user}` token template. */
export function selectionToolUserTemplate(tool: ToolChestTool): string | null {
  if (tool.type !== "selection") return null;
  const items = tool.payload?.selection?.items;
  if (!Array.isArray(items)) return null;
  for (const item of items) {
    const template =
      item.dynamicText?.template ?? (item.text && /\{[^{}]+\}/.test(item.text) ? item.text : "");
    if (template && templateNeedsUser(template)) return template;
  }
  return null;
}

/** Unique content-addressed item references in a snapshot. */
export function selectionSnapshotResourceRefs(
  snapshot: ToolSelectionSnapshot,
): Array<{ assetHash: string; assetKind: AssetKind }> {
  const seen = new Set<string>();
  const refs: Array<{ assetHash: string; assetKind: AssetKind }> = [];
  for (const item of snapshot.items) {
    if (typeof item.assetHash !== "string" || !isAssetKind(item.assetKind)) continue;
    const hash = normalizeSha256(item.assetHash);
    if (!hash || seen.has(hash)) continue;
    seen.add(hash);
    refs.push({ assetHash: hash, assetKind: item.assetKind });
  }
  return refs;
}
