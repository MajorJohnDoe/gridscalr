import { findCategory, normalizeRoom } from "../../model/categories";
import { buildLayerHierarchy } from "../../model/layerHierarchy";
import { itemIsVisible, isMeasurementKind } from "../../model/layers";
import { itemScaleForDisplay } from "../../model/measure";
import { calculateQuantities } from "../../model/quantity";
import type { PageId, Project } from "../../model/types";

/**
 * Pure counts behind the Takeoff tab's pipeline strip and its "why is a
 * number missing" line. Every count is derived from the same item, layer and
 * scale rules the quantity engine uses; nothing is stored. The space count
 * arrives from the caller because derived space areas belong to the spaces
 * feature and are never recomputed here.
 */
export interface TakeoffPipeline {
  /** Visible measurements, whatever their category or room. */
  visibleMeasurements: number;
  /** Visible measurements with a resolvable category id. */
  categorized: number;
  /** Visible measurements with no category id but a free-text room. */
  onlyRoom: number;
  /** Visible measurements with neither a category id nor a room. */
  uncategorized: number;
  /** Measurements excluded because they or their layer are hidden. */
  hiddenExcluded: number;
  /** Visible length/area/volume measurements whose page has no scale. */
  withoutScale: number;
  /** First page (in layer order) holding a measurement without a scale. */
  firstUncalibratedPageId: PageId | null;
  /** Quantity rows in the complete (all-pages) summary. */
  quantityRows: number;
  /** Quantity rows whose order quantity is above zero. */
  orderRows: number;
  /** Rows where deductions exceed gross and the net clamped to zero. */
  clampedRows: number;
  /** Register rooms without a usable area, supplied by the caller. */
  spacesWithoutArea: number;
}

const SCALED_KINDS = new Set(["length", "area", "radius", "diameter", "arc", "volume"]);

export function takeoffPipeline(project: Project, spacesWithoutArea = 0): TakeoffPipeline {
  const hierarchy = buildLayerHierarchy(project.layers);
  let categorized = 0;
  let onlyRoom = 0;
  let uncategorized = 0;
  let hiddenExcluded = 0;
  let withoutScale = 0;
  let firstUncalibratedPageId: PageId | null = null;

  for (const layer of project.layers) {
    for (const item of layer.items) {
      if (!isMeasurementKind(item.kind)) continue;
      if (!itemIsVisible(item, layer, hierarchy)) {
        hiddenExcluded += 1;
        continue;
      }
      if (findCategory(project, item.categoryId)) categorized += 1;
      else if (normalizeRoom(item.room ?? "")) onlyRoom += 1;
      else uncategorized += 1;
      if (SCALED_KINDS.has(item.kind) && !itemScaleForDisplay(item, project)) {
        withoutScale += 1;
        firstUncalibratedPageId ??= item.pageId;
      }
    }
  }

  const summary = calculateQuantities(project, { page: "all", includeHidden: false });
  return {
    visibleMeasurements: categorized + onlyRoom + uncategorized,
    categorized,
    onlyRoom,
    uncategorized,
    hiddenExcluded,
    withoutScale,
    firstUncalibratedPageId,
    quantityRows: summary.rows.length,
    orderRows: summary.rows.filter((row) => row.orderQuantity > 0).length,
    clampedRows: summary.rows.filter((row) => row.clamped).length,
    spacesWithoutArea,
  };
}
