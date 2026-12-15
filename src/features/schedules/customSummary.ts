import { formatNumber } from "../../i18n/format";
import { t } from "../../i18n";
import { itemScale } from "../../model/calibration";
import { categoryForItem } from "../../model/categories";
import { countQuantityOf, countTypeFor } from "../../model/countTypes";
import { itemIsVisible } from "../../model/layers";
import { buildLayerHierarchy } from "../../model/layerHierarchy";
import {
  calculateQuantities,
  quantityTypeOf,
  type QuantityRow,
  type QuantityType,
} from "../../model/quantity";
import { isCountedInTakeoff } from "../../model/takeoff";
import type { CustomSummaryCard, CustomSummaryCardKind, Project, Space } from "../../model/types";
import type { SpaceArea } from "../spaces";

/**
 * User-defined summary key figures ("egna nyckeltal"): pure compute over the
 * same sources the built-in cards read. A custom card stores intent only and
 * always derives its number — the category quantity net in its natural unit
 * (from the quantity rows, the one aggregation every takeoff surface shares),
 * the counted pieces of one count type, the register room count, or the
 * summed derived room areas. Hidden and takeoff-excluded items never count;
 * a deleted or missing source reports zero with `sourceMissing` so the card
 * offers Configure instead of a plausible wrong number. Custom cards are
 * project totals: they ignore the Takeoff tab's schedule filter so the same
 * figure shows in the tab and in the takeoff workspace overview.
 */

export interface CustomSummaryCardValue {
  /** The definition id from `Project.customSummaryCards`. */
  id: string;
  name: string;
  kind: CustomSummaryCardKind;
  sourceId?: string;
  visible: boolean;
  value: number;
  text: string;
  unit: string;
  /** True when the card's category/count type does not exist in the project. */
  sourceMissing: boolean;
  /** Rooms without a usable area (spaceArea cards). */
  missingCount: number;
  /** Counted category measurements without a page scale (category cards). */
  uncalibratedCount: number;
  /** True when there is nothing to count (no source, or no rooms). */
  empty: boolean;
}

const TYPE_ORDER: readonly QuantityType[] = ["length", "area", "count", "angle", "slope", "volume"];

const SCALE_TYPES: ReadonlySet<QuantityType> = new Set(["length", "area", "volume"]);

export interface CustomCategoryQuantity {
  type: QuantityType;
  unit: string;
  /** Sum of the clamped quantity-row nets for the category and type. */
  net: number;
  gross: number;
  deduction: number;
  clamped: boolean;
  /** Counted items of this type in the category without a usable scale. */
  uncalibratedCount: number;
}

function rowsForCategory(rows: readonly QuantityRow[], categoryId: string): QuantityRow[] {
  return rows.filter((row) => row.categoryId === categoryId);
}

/** Counted, visible items in one category whose type needs a page scale. */
function uncalibratedInCategory(
  project: Project,
  categoryId: string,
  type: QuantityType | undefined,
): number {
  const hierarchy = buildLayerHierarchy(project.layers);
  let count = 0;
  for (const layer of project.layers) {
    for (const item of layer.items) {
      const itemType = quantityTypeOf(item);
      if (!itemType || !SCALE_TYPES.has(itemType)) continue;
      if (type && itemType !== type) continue;
      if (categoryForItem(project, item)?.id !== categoryId) continue;
      if (!itemIsVisible(item, layer, hierarchy)) continue;
      if (!isCountedInTakeoff(item)) continue;
      const scale = itemScale(item, project);
      if (!scale || !(scale.pointsPerMeter > 0)) count += 1;
    }
  }
  return count;
}

/**
 * The category card's natural quantity: the first quantity type (in the
 * quantity totals order) with counted rows in the category, netted exactly
 * as the quantity rows net it. Other types in the same category stay in the
 * quantity table; a card shows one natural unit, never a sum across units.
 */
export function customCategoryQuantity(
  project: Project,
  categoryId: string,
  rows: readonly QuantityRow[],
): CustomCategoryQuantity | undefined {
  const categoryRows = rowsForCategory(rows, categoryId);
  for (const type of TYPE_ORDER) {
    const typed = categoryRows.filter((row) => row.type === type);
    if (!typed.length) continue;
    return {
      type,
      unit: typed[0].unit,
      net: typed.reduce((total, row) => total + row.net, 0),
      gross: typed.reduce((total, row) => total + row.gross, 0),
      deduction: typed.reduce((total, row) => total + row.deduction, 0),
      clamped: typed.some((row) => row.clamped),
      uncalibratedCount: uncalibratedInCategory(project, categoryId, type),
    };
  }
  return undefined;
}

function countTypePieces(project: Project, countTypeId: string): number {
  const hierarchy = buildLayerHierarchy(project.layers);
  let pieces = 0;
  for (const layer of project.layers) {
    for (const item of layer.items) {
      if (item.kind !== "count") continue;
      if (countTypeFor(project, item.countType).id !== countTypeId) continue;
      if (!itemIsVisible(item, layer, hierarchy)) continue;
      if (!isCountedInTakeoff(item)) continue;
      pieces += countQuantityOf(item);
    }
  }
  return pieces;
}

function base(
  card: CustomSummaryCard,
  value: number,
  text: string,
  unit: string,
  extra: Partial<CustomSummaryCardValue> = {},
): CustomSummaryCardValue {
  return {
    id: card.id,
    name: card.name,
    kind: card.kind,
    sourceId: card.sourceId,
    visible: card.visible !== false,
    value,
    text,
    unit,
    sourceMissing: false,
    missingCount: 0,
    uncalibratedCount: 0,
    empty: false,
    ...extra,
  };
}

/**
 * Every custom card definition with its derived value, in definition order.
 * `rooms` and `areas` are the summary loop's own register reads, reused so
 * the custom spaces cards can never disagree with the built-in ones.
 */
export function computeCustomSummaryCards(
  project: Project,
  rooms: readonly Space[],
  areas: ReadonlyMap<string, SpaceArea>,
): CustomSummaryCardValue[] {
  const cards = project.customSummaryCards ?? [];
  if (!cards.length) return [];
  const categoryIds = new Set(project.categories.map((category) => category.id));
  const countTypeIds = new Set(project.countTypes.map((type) => type.id));
  const quantityRows = cards.some((card) => card.kind === "category")
    ? calculateQuantities(project, { page: "all" }).rows
    : [];

  let roomAreaTotal = 0;
  let roomAreaMissing = 0;
  for (const room of rooms) {
    const area = areas.get(room.id);
    if (!area || area.areaM2 === null) roomAreaMissing += 1;
    else roomAreaTotal += area.areaM2;
  }

  return cards.map((card) => {
    switch (card.kind) {
      case "spaces":
        return base(card, rooms.length, formatNumber(rooms.length, 0), t("unit.pcs"), {
          empty: rooms.length === 0,
        });
      case "spaceArea":
        return base(card, roomAreaTotal, formatNumber(roomAreaTotal, 2), "m²", {
          missingCount: roomAreaMissing,
          empty: rooms.length === 0,
        });
      case "countType": {
        const sourceMissing = !card.sourceId || !countTypeIds.has(card.sourceId);
        const value = sourceMissing ? 0 : countTypePieces(project, card.sourceId!);
        return base(card, value, formatNumber(value, 0), t("unit.pcs"), {
          sourceMissing,
          empty: sourceMissing,
        });
      }
      case "category": {
        const sourceMissing = !card.sourceId || !categoryIds.has(card.sourceId);
        if (sourceMissing) {
          return base(card, 0, formatNumber(0, 2), project.settings.lengthUnit, {
            sourceMissing: true,
            empty: true,
          });
        }
        const quantity = customCategoryQuantity(project, card.sourceId!, quantityRows);
        if (!quantity) {
          return base(card, 0, formatNumber(0, 2), project.settings.lengthUnit, {
            uncalibratedCount: uncalibratedInCategory(project, card.sourceId!, undefined),
          });
        }
        return base(
          card,
          quantity.net,
          formatNumber(quantity.net, quantity.type === "count" ? 0 : 2),
          quantity.unit,
          { uncalibratedCount: quantity.uncalibratedCount },
        );
      }
    }
  });
}
