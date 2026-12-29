import { buildLayerHierarchy, layerEffectiveState } from "../../model/layerHierarchy";
import { itemIsLocked, layerKindForItem, layerVisibleOnPage } from "../../model/layers";
import type { LayerKind, Project, SelectionRef } from "../../model/types";

/**
 * Pure rules for moving an item row onto a layer header in the Layers panel.
 *
 * Validation mirrors `moveItemsToLayer` in the model so a drag cannot disagree
 * with the layer selectors and menus: same-kind layers only, and neither the
 * source item, its layer/group, nor the target layer/group may be locked.
 * Hidden targets are allowed, matching the existing move operation; the
 * controller labels them so the result is not a surprise.
 */

export type ItemLayerMoveRejection = "unknown" | "same" | "kind" | "lockedItem" | "lockedTarget";

export interface LayerDropRect {
  id: string;
  left: number;
  right: number;
  top: number;
  bottom: number;
}

type LayerProject = Pick<Project, "layers">;

function sourceEntry(project: LayerProject, ref: SelectionRef) {
  const source = project.layers.find((layer) => layer.id === ref.layerId);
  if (!source) return null;
  const item = source.items.find((entry) => entry.id === ref.itemId);
  return item ? { source, item } : null;
}

export function itemSourceKind(project: LayerProject, ref: SelectionRef): LayerKind {
  return project.layers.find((layer) => layer.id === ref.layerId)?.kind ?? "measure";
}

/** Why a row cannot start a drag, or null when it can. */
export function itemDragStartRejection(
  project: LayerProject,
  ref: SelectionRef,
): "unknown" | "lockedItem" | null {
  const entry = sourceEntry(project, ref);
  if (!entry) return "unknown";
  const hierarchy = buildLayerHierarchy(project.layers);
  return itemIsLocked(entry.item, entry.source, hierarchy) ? "lockedItem" : null;
}

/** Why dropping one item ref onto a layer is refused, or null when allowed. */
export function itemLayerMoveRejection(
  project: LayerProject,
  ref: SelectionRef,
  targetLayerId: string,
): ItemLayerMoveRejection | null {
  const entry = sourceEntry(project, ref);
  if (!entry) return "unknown";
  const target = project.layers.find((layer) => layer.id === targetLayerId);
  if (!target) return "unknown";
  if (target.id === entry.source.id) return "same";
  const itemKind = layerKindForItem(entry.item.kind);
  if (entry.source.kind !== target.kind || itemKind !== target.kind) return "kind";
  const hierarchy = buildLayerHierarchy(project.layers);
  if (itemIsLocked(entry.item, entry.source, hierarchy)) return "lockedItem";
  if (layerEffectiveState(hierarchy, target.id, entry.item.pageId)?.locked ?? false) {
    return "lockedTarget";
  }
  return null;
}

/** True when the target layer is hidden for the item's page (own or ancestor). */
export function itemTargetHidden(
  project: LayerProject,
  ref: SelectionRef,
  targetLayerId: string,
): boolean {
  const entry = sourceEntry(project, ref);
  const target = project.layers.find((layer) => layer.id === targetLayerId);
  if (!entry || !target) return false;
  const hierarchy = buildLayerHierarchy(project.layers);
  return !layerVisibleOnPage(target, entry.item.pageId, hierarchy);
}

/** Rendered layer node under a pointer, using pure viewport rectangles. */
export function itemDropTargetId(
  rects: readonly LayerDropRect[],
  clientX: number,
  clientY: number,
): string | null {
  for (const rect of rects) {
    if (
      clientX >= rect.left &&
      clientX <= rect.right &&
      clientY >= rect.top &&
      clientY <= rect.bottom
    ) {
      return rect.id;
    }
  }
  return null;
}

/**
 * Whether a target row's label should sit above the row instead of below it.
 * Measured against the scrolling viewport, not the full list content, so a row
 * near the visible bottom never places the label where the dock body clips it.
 */
export function itemDropLabelAbove(
  row: { top: number; bottom: number },
  viewport: { top: number; bottom: number },
  clearance = 28,
): boolean {
  return viewport.bottom - row.bottom < clearance && row.top - viewport.top > clearance;
}
