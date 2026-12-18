import {
  assetKindForMime,
  canonicalJson,
  normalizeSha256,
  type AssetKind,
} from "../../../model/assets";
import { pageScale } from "../../../model/calibration";
import { isMeasurementKind } from "../../../model/layers";
import type {
  ContentResource,
  ImageAsset,
  LayerKind,
  MarkupItem,
  PageId,
  Point,
  Project,
  ToolSelectionItem,
  ToolSelectionSnapshot,
} from "../../../model/types";
import { resolvePlacementCategoryId, resolvePlacementCountType } from "./place";
import { isValidSelectionSnapshot, selectionSnapshotLayerKind } from "./selectionTool";
import { isUsableImageResource } from "./imageTool";
import { isUsableRawSvgResource } from "./rawSvgTool";
import { isUsableSvgResource } from "./svgTool";
import { dynamicTextForPlacement, templateHasTokens, type TokenValues } from "./tokens";

/**
 * Phase 2E selection/composition placement planning. Translates every
 * snapshot item by the delta from the stored anchor to the snapped click
 * point, gives it a fresh id, resolves resources/categories/count types/page
 * scale and resolves dynamic tokens to editable snapshots. Pure values only;
 * the controller applies the plan in one store mutation.
 */

export type SelectionPlacementFailure = "invalidSnapshot" | "missingResource" | "invalidResource";

export interface SelectionPlacementPlan {
  items: MarkupItem[];
  layerKind: LayerKind;
  /** All referenced resources, sorted by hash; passed to asset registration. */
  resources: ContentResource[];
  /** Existing or pre-allocated project asset id per content hash. */
  assetIdByHash: Map<string, string>;
  missingResourceHashes: string[];
}

export type SelectionPlacementResult =
  { ok: true; plan: SelectionPlacementPlan } | { ok: false; reason: SelectionPlacementFailure };

export type SelectionResourceResolution =
  { ok: true; resource: ContentResource } | { ok: false; reason: "missing" | "invalid" };

export type SelectionResourceResolver = (
  assetHash: string,
  assetKind: AssetKind,
) => SelectionResourceResolution;

export interface SelectionPlacementInput {
  project: Project;
  snapshot: ToolSelectionSnapshot;
  anchor: Point;
  pageId: PageId;
  values: TokenValues;
  now: string;
  newId: (prefix: string) => string;
  resolveResource: SelectionResourceResolver;
  /** Home the tool belongs to: project resources must exist there; local ones may register. */
  sourceHome: "project" | "local";
}

function assetKindMatches(asset: ImageAsset, resource: ContentResource): boolean {
  if (asset.kind !== undefined) return asset.kind === resource.kind;
  return assetKindForMime(asset.mime) === resource.kind;
}

export function findProjectAssetForSelectionResource(
  project: Project,
  resource: ContentResource,
): ImageAsset | undefined {
  const hash = normalizeSha256(resource.sha256);
  if (!hash) return undefined;
  const values = Object.values(project.assets ?? {});
  const byHash = values.find(
    (asset) => normalizeSha256(asset.sha256) === hash && assetKindMatches(asset, resource),
  );
  if (byHash) return byHash;
  return values.find((asset) => {
    if (normalizeSha256(asset.sha256)) return false;
    if (!assetKindMatches(asset, resource)) return false;
    if (resource.kind === "svg") {
      return (
        asset.mime === "image/svg+xml" &&
        asset.svg !== undefined &&
        resource.svg !== undefined &&
        canonicalJson(asset.svg) === canonicalJson(resource.svg)
      );
    }
    return (
      asset.mime === resource.mime && typeof asset.data === "string" && asset.data === resource.data
    );
  });
}

function usableResource(
  resource: ContentResource | null,
  kind: AssetKind,
): resource is ContentResource {
  if (!resource || resource.kind !== kind) return false;
  if (!normalizeSha256(resource.sha256)) return false;
  if (kind === "rawSvg") return isUsableRawSvgResource(resource);
  return kind === "svg" ? isUsableSvgResource(resource) : isUsableImageResource(resource);
}

function translateSnapshotItem(
  template: ToolSelectionItem,
  dx: number,
  dy: number,
  newId: (prefix: string) => string,
  pageId: PageId,
  now: string,
): MarkupItem {
  const placed = structuredClone(template) as ToolSelectionItem & MarkupItem;
  delete (placed as { assetHash?: string }).assetHash;
  delete (placed as { assetKind?: AssetKind }).assetKind;
  placed.id = newId("item");
  placed.pageId = pageId;
  placed.points = template.points.map((point) => ({ x: point.x + dx, y: point.y + dy }));
  placed.createdAt = now;
  placed.updatedAt = now;
  placed.visible = true;
  placed.locked = false;
  delete placed.excludedFromTakeoff;
  if (placed.labelAnchor) {
    placed.labelAnchor = {
      x: placed.labelAnchor.x + dx,
      y: placed.labelAnchor.y + dy,
    };
  }
  if (template.kind !== "image") delete placed.image;
  return placed;
}

export function planSelectionPlacement(input: SelectionPlacementInput): SelectionPlacementResult {
  const { project, snapshot, anchor, pageId, values, now, newId } = input;
  const layerKind = selectionSnapshotLayerKind(snapshot);
  if (!layerKind || !isValidSelectionSnapshot(snapshot)) {
    return { ok: false, reason: "invalidSnapshot" };
  }
  const dx = anchor.x - snapshot.anchor.x;
  const dy = anchor.y - snapshot.anchor.y;
  const resources: ContentResource[] = [];
  const resourceByHash = new Map<string, ContentResource>();
  const missingResourceHashes: string[] = [];
  const invalidResourceHashes: string[] = [];
  const assetIdByHash = new Map<string, string>();
  for (const item of snapshot.items) {
    if (item.kind !== "image") continue;
    const hash = normalizeSha256(item.assetHash);
    if (!hash || !item.assetKind) {
      missingResourceHashes.push(String(item.assetHash ?? ""));
      continue;
    }
    let resource = resourceByHash.get(hash);
    if (!resource) {
      const resolution = input.resolveResource(hash, item.assetKind);
      if (!resolution.ok) {
        if (resolution.reason === "invalid") invalidResourceHashes.push(hash);
        else missingResourceHashes.push(hash);
        continue;
      }
      const resolved = resolution.resource;
      if (!usableResource(resolved, item.assetKind) || normalizeSha256(resolved.sha256) !== hash) {
        invalidResourceHashes.push(hash);
        continue;
      }
      resource = { ...resolved, sha256: hash };
      resourceByHash.set(hash, resource);
      resources.push(resource);
    }
    if (!assetIdByHash.has(hash)) {
      const existing = findProjectAssetForSelectionResource(project, resource);
      if (!existing && input.sourceHome === "project") {
        missingResourceHashes.push(hash);
        continue;
      }
      assetIdByHash.set(hash, existing?.id ?? newId("img"));
    }
  }
  if (missingResourceHashes.length || invalidResourceHashes.length) {
    return {
      ok: false,
      reason: invalidResourceHashes.length ? "invalidResource" : "missingResource",
    };
  }
  const items: MarkupItem[] = [];
  for (const template of snapshot.items) {
    const placed = translateSnapshotItem(template, dx, dy, newId, pageId, now);
    if (placed.kind === "image") {
      const hash = normalizeSha256(template.assetHash) as string;
      const assetId = assetIdByHash.get(hash);
      if (!assetId) return { ok: false, reason: "missingResource" };
      placed.image = { assetId, mode: "annotation" };
    }
    placed.scale = isMeasurementKind(placed.kind) ? (pageScale(project, pageId) ?? null) : null;
    if (placed.categoryId) {
      const resolved = resolvePlacementCategoryId(project, placed.categoryId);
      if (resolved) placed.categoryId = resolved;
      else delete placed.categoryId;
    }
    if (placed.kind === "count" && placed.countType) {
      placed.countType = resolvePlacementCountType(project, placed.countType);
    }
    const tokenTemplate =
      template.dynamicText?.template ??
      (template.text && templateHasTokens(template.text) ? template.text : undefined);
    if (tokenTemplate && templateHasTokens(tokenTemplate)) {
      const resolved = dynamicTextForPlacement(tokenTemplate, values, now);
      placed.text = resolved.text;
      placed.dynamicText = resolved.dynamicText;
      if (placed.kind === "textbox" && placed.runs) placed.runs = [{ text: resolved.text }];
    }
    items.push(placed);
  }
  resources.sort((left, right) => left.sha256.localeCompare(right.sha256));
  return {
    ok: true,
    plan: {
      items,
      layerKind,
      resources,
      assetIdByHash,
      missingResourceHashes: [],
    },
  };
}

/** Preview items translated to the pointer, used by the canvas group ghost. */
export function selectionPreviewItems(
  snapshot: ToolSelectionSnapshot | undefined,
  anchor: Point,
): MarkupItem[] | null {
  if (!isValidSelectionSnapshot(snapshot)) return null;
  const dx = anchor.x - snapshot.anchor.x;
  const dy = anchor.y - snapshot.anchor.y;
  return snapshot.items.map((template) => {
    const preview = translateSnapshotItem(template, dx, dy, () => "", "", "");
    if (preview.kind !== "image") delete preview.image;
    return preview;
  });
}
