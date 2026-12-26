import { findItem, isMeasurementKind, itemIsLocked, itemIsVisible } from "../../../model/layers";
import { buildLayerHierarchy } from "../../../model/layerHierarchy";
import type {
  TakeoffRowSpaceLinkInput,
  TakeoffRowSpaceLinkReason,
  TakeoffRowSpaceLinkResolution,
} from "./underlagTypes";

/**
 * Pure row-space-link eligibility for L4a3/L4a2c. A row can offer the link
 * picker only when it is one item-mode measurement row resolving to a single
 * visible, unlocked area measurement. Existing visibility/lock predicates are
 * reused so this never drifts from the layer rules. No mutation, UI or store.
 */
export function takeoffRowSpaceLinkEligibility(
  input: TakeoffRowSpaceLinkInput,
): TakeoffRowSpaceLinkResolution {
  const ineligible = (
    reason: TakeoffRowSpaceLinkReason,
    ref: { layerId: string; itemId: string } | null = null,
    pageId: string | null = null,
    spaceId: string | null = null,
  ): TakeoffRowSpaceLinkResolution => ({
    eligible: false,
    reason,
    ref,
    pageId,
    spaceId,
  });

  const { project, schedule, result } = input;
  const rowId = typeof input.rowId === "string" ? input.rowId.trim() : "";
  if (!project || !schedule || !result || !rowId) return ineligible("other");
  if (result.rowMode === "grouped") return ineligible("grouped");
  if (schedule.source !== "measurements" || result.source !== "measurements") {
    return ineligible("nonMeasurement");
  }
  const row = result.rows.find((entry) => entry.rowId === rowId);
  if (!row) return ineligible("missing");
  const entityId = typeof row.entityId === "string" ? row.entityId.trim() : "";
  if (!entityId) return ineligible("other");
  const found = findItem(project, entityId);
  if (!found) return ineligible("missing", null, row.pageId ?? null, null);
  const { layer, item } = found;
  const ref = { layerId: layer.id, itemId: item.id };
  const spaceId = item.spaceId ?? null;
  if (!isMeasurementKind(item.kind)) {
    return ineligible("nonMeasurement", ref, item.pageId, spaceId);
  }
  const hierarchy = buildLayerHierarchy(project.layers);
  if (!itemIsVisible(item, layer, hierarchy)) {
    return ineligible("hidden", ref, item.pageId, spaceId);
  }
  if (item.kind !== "area") return ineligible("nonArea", ref, item.pageId, spaceId);
  if (itemIsLocked(item, layer, hierarchy)) {
    return ineligible("locked", ref, item.pageId, spaceId);
  }
  return {
    eligible: true,
    reason: null,
    ref,
    pageId: item.pageId,
    spaceId,
  };
}
