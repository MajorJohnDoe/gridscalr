import { canonicalColor } from "../color";
import { buildLayerHierarchy, layerEffectiveState } from "../layerHierarchy";
import { imageAssetIsSvg } from "../images";
import { findItem } from "../layers";
import { resolveSelection } from "../selection";
import { translatePoints } from "../geometry";
import { emptyResult, touch } from "./shared";
import type { ItemCommandResult } from "./shared";
import type { CustomValue, ImageMode, InspectionStatus, Project, SelectionRef } from "../types";

export type { ItemCommandResult } from "./shared";

export function emptyItemCommandResult(): ItemCommandResult {
  return emptyResult();
}

/**
 * Visibility follows the layer rule: a hidden layer can never be bypassed by
 * showing an item, but hiding an item is always allowed.
 */
export function setItemsVisible(
  project: Project,
  refs: SelectionRef[],
  visible: boolean,
): ItemCommandResult {
  const result = emptyResult();
  const hierarchy = buildLayerHierarchy(project.layers);
  for (const entry of resolveSelection(project, refs)) {
    if (visible && !layerEffectiveState(hierarchy, entry.layer.id, entry.item.pageId)?.visible) {
      result.skippedLayerHidden += 1;
      continue;
    }
    entry.item.visible = visible;
    touch(entry.item);
    result.changed += 1;
  }
  return result;
}

/**
 * Locking an item is always allowed. Unlocking is blocked while the layer is
 * locked, because the layer would immediately lock it again.
 */
export function setItemsLocked(
  project: Project,
  refs: SelectionRef[],
  locked: boolean,
): ItemCommandResult {
  const result = emptyResult();
  const hierarchy = buildLayerHierarchy(project.layers);
  for (const entry of resolveSelection(project, refs)) {
    if (!locked && layerEffectiveState(hierarchy, entry.layer.id, entry.item.pageId)?.locked) {
      result.skippedLayerLocked += 1;
      continue;
    }
    entry.item.locked = locked;
    touch(entry.item);
    result.changed += 1;
  }
  return result;
}

/**
 * Sets takeoff inclusion for a whole selection in one caller-owned mutation,
 * so one `store.mutate` is exactly one undo step.
 *
 * Exclusion changes no visibility or locking: the item still renders and
 * exports as drawing content, and only quantity derivation skips it (see
 * `isCountedInTakeoff`). Locked items (the item itself or any ancestor layer)
 * are skipped and counted in `skippedLocked`; effectively hidden items are a
 * no-op counted in `skippedHidden`, because they are already uncounted and
 * their flag must not change behind the user's back. Items already in the
 * target state are not counted as changed and keep their `updatedAt`.
 */
export function setItemsTakeoffExcluded(
  project: Project,
  refs: SelectionRef[],
  excluded: boolean,
): ItemCommandResult {
  const result = emptyResult();
  const hierarchy = buildLayerHierarchy(project.layers);
  for (const entry of resolveSelection(project, refs)) {
    if (entry.locked) {
      result.skippedLocked += 1;
      continue;
    }
    const layerVisible =
      layerEffectiveState(hierarchy, entry.layer.id, entry.item.pageId)?.visible ?? true;
    const effectivelyVisible = entry.item.visible !== false && layerVisible;
    if (!effectivelyVisible) {
      result.skippedHidden += 1;
      continue;
    }
    if ((entry.item.excludedFromTakeoff === true) === excluded) continue;
    if (excluded) entry.item.excludedFromTakeoff = true;
    else delete entry.item.excludedFromTakeoff;
    touch(entry.item);
    result.changed += 1;
  }
  return result;
}

/** Alias kept next to the `excludedFromTakeoff` field name it writes. */
export const setItemsExcludedFromTakeoff = setItemsTakeoffExcluded;

/** Deletes every selected item that is not protected by an item or layer lock. */
export function deleteItems(project: Project, refs: SelectionRef[]): ItemCommandResult {
  const result = emptyResult();
  for (const entry of resolveSelection(project, refs)) {
    if (entry.locked) {
      result.skippedLocked += 1;
      continue;
    }
    const index = entry.layer.items.indexOf(entry.item);
    if (index < 0) continue;
    entry.layer.items.splice(index, 1);
    result.changed += 1;
  }
  return result;
}

export function translateItems(
  project: Project,
  refs: SelectionRef[],
  dx: number,
  dy: number,
): ItemCommandResult {
  const result = emptyResult();
  for (const entry of resolveSelection(project, refs)) {
    if (entry.locked) {
      result.skippedLocked += 1;
      continue;
    }
    entry.item.points = translatePoints(entry.item.points, dx, dy);
    touch(entry.item);
    result.changed += 1;
  }
  return result;
}

export function setItemsColor(
  project: Project,
  refs: SelectionRef[],
  color: string,
): ItemCommandResult {
  const result = emptyResult();
  const next = canonicalColor(color);
  if (!next) return result;
  for (const entry of resolveSelection(project, refs)) {
    if (entry.locked) {
      result.skippedLocked += 1;
      continue;
    }
    entry.item.color = next;
    touch(entry.item);
    result.changed += 1;
  }
  return result;
}

export function setItemsStatus(
  project: Project,
  refs: SelectionRef[],
  status: InspectionStatus | null,
): ItemCommandResult {
  const result = emptyResult();
  for (const entry of resolveSelection(project, refs)) {
    if (entry.item.kind !== "symbol") continue;
    if (entry.locked) {
      result.skippedLocked += 1;
      continue;
    }
    if (status) entry.item.status = status;
    else delete entry.item.status;
    touch(entry.item);
    result.changed += 1;
  }
  return result;
}

export function setItemsStrokeWidth(
  project: Project,
  refs: SelectionRef[],
  width: number,
): ItemCommandResult {
  const result = emptyResult();
  for (const entry of resolveSelection(project, refs)) {
    if (entry.locked) {
      result.skippedLocked += 1;
      continue;
    }
    entry.item.strokeWidth = width;
    touch(entry.item);
    result.changed += 1;
  }
  return result;
}

export function setItemsImageMode(
  project: Project,
  refs: SelectionRef[],
  mode: ImageMode,
): ItemCommandResult {
  const result = emptyResult();
  for (const entry of resolveSelection(project, refs)) {
    if (entry.item.kind !== "image" || !entry.item.image) continue;
    // SVG items are annotation/draw-layer only (ADR 0020); never switch them
    // to the background decal pass, even from a generic image command.
    if (imageAssetIsSvg(project, entry.item)) continue;
    if (entry.locked) {
      result.skippedLocked += 1;
      continue;
    }
    entry.item.image = { ...entry.item.image, mode };
    touch(entry.item);
    result.changed += 1;
  }
  return result;
}

export function setItemsOpacity(
  project: Project,
  refs: SelectionRef[],
  opacity: number,
): ItemCommandResult {
  const result = emptyResult();
  const value = Math.max(0, Math.min(1, opacity));
  for (const entry of resolveSelection(project, refs)) {
    if (entry.item.kind !== "image") continue;
    if (entry.locked) {
      result.skippedLocked += 1;
      continue;
    }
    entry.item.opacity = value;
    touch(entry.item);
    result.changed += 1;
  }
  return result;
}

/** Removes every manual label placement so the label returns to its default spot. */
export function resetItemLabelPlacement(project: Project, itemId: string): ItemCommandResult {
  const result = emptyResult();
  const target = findItem(project, itemId)?.item;
  if (!target) return result;
  delete target.labelOffset;
  delete target.labelAnchor;
  delete target.labelFit;
  touch(target);
  result.changed += 1;
  return result;
}

/** Sets or clears one measurement custom value, dropping an empty custom object. */
export function setItemCustomValue(
  project: Project,
  itemId: string,
  fieldId: string,
  value: CustomValue | undefined,
): ItemCommandResult {
  const result = emptyResult();
  const target = findItem(project, itemId)?.item;
  if (!target) return result;
  if (value === undefined) {
    if (target.custom) {
      delete target.custom[fieldId];
      if (!Object.keys(target.custom).length) delete target.custom;
    }
  } else {
    target.custom = { ...target.custom, [fieldId]: value };
  }
  touch(target);
  result.changed += 1;
  return result;
}
