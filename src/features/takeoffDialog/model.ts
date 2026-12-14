import type { QuantityRow } from "../../model/quantity";
import type { Project, SummaryCardId } from "../../model/types";

/**
 * Pure rules for the unified takeoff workspace (Mängd). The lenses are views
 * over the same store the hub, the Takeoff tab and the Order dialog already
 * use; this module only decides lens identity, where a KPI card Configure
 * lands, and which order rows share one waste/rounding editor.
 */

export type TakeoffLens = "overview" | "objects" | "fields" | "tables" | "cards" | "order";

export const TAKEOFF_LENSES: readonly TakeoffLens[] = [
  "overview",
  "objects",
  "fields",
  "tables",
  "cards",
  "order",
];

export function isTakeoffLens(value: unknown): value is TakeoffLens {
  return typeof value === "string" && (TAKEOFF_LENSES as readonly string[]).includes(value);
}

/**
 * The object a card's Configure should focus in the Objects lens: the first
 * object feeding the card, or the first object of the card's kind when no
 * source is fed yet (the missing-role case the Configure button exists for).
 * Rooms and Area read the space register, so they return no object.
 */
export function cardObjectFocusId(
  project: Pick<Project, "categories" | "countTypes">,
  cardId: SummaryCardId,
): string | undefined {
  if (cardId === "wallLength") {
    return (
      project.categories.find((category) => category.summaryRole === "wall") ??
      project.categories[0]
    )?.id;
  }
  if (cardId === "doors") {
    return (
      project.countTypes.find((type) => type.summaryRole === "door") ??
      project.countTypes.find((type) => type.id === "door") ??
      project.countTypes[0]
    )?.id;
  }
  return undefined;
}

/** One waste/rounding editor per category appearing in the order rows. */
export interface WasteRowEntry {
  categoryId: string;
  categoryName: string;
  wastePercent: number;
  roundingStep: number;
}

export function wasteEntriesForRows(rows: readonly QuantityRow[]): WasteRowEntry[] {
  const seen = new Map<string, WasteRowEntry>();
  for (const row of rows) {
    if (!seen.has(row.categoryId)) {
      seen.set(row.categoryId, {
        categoryId: row.categoryId,
        categoryName: row.categoryName,
        wastePercent: row.wastePercent,
        roundingStep: row.roundingStep,
      });
    }
  }
  return [...seen.values()];
}
